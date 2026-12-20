import { Ionicons } from "@expo/vector-icons";
import { formatClockTime, formatHumanDate } from '@/utils/date';
import { useEffect, useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { AlivePressable as Pressable } from '@/components/kit/Alive';

import { LingTextInput as TextInput, type LingTextInputRef } from '@/components/kit/LingTextInput';

import {
    buildCashierLineHistoryEntry,
    ensureUniqueCashierItemIds,
    formatAmountStyle,
    formatCashierAmount,
    formatCashierLabel,
    formatCashierLabelWithoutPrice,
    formatCashierLineDateTime,
    formatCashierProductLabel,
    parseCashierPurchase,
    getCashierPurchaseAlternatives,
    parseCashierPurchases,
} from "@/utils/cashier";
import { radii, spacing } from "@/utils/theme";
import type { CashierLineHistoryEntry, CashierLineItem } from "@/utils/types";

import { activePalette } from '@/utils/activePalette';
type CashierListInputProps = {
  items: CashierLineItem[];
  draftInput?: string;
  onDraftInputChange?: (input:string)=>void;
  onItemsChange: (items: CashierLineItem[]) => void;
  readOnly?: boolean;
  showValidationActions?: boolean;
  allowPartial?:boolean;
  showAddButton?: boolean;
  scrollableList?: boolean;
  scrollListBottomPadding?: number;
  /** Masque le bouton « Coller plusieurs lignes » : la pastille de l'en-tête le remplace. */
  showBulkButton?: boolean;
  /** Incrémenter ce compteur ouvre la feuille « Coller plusieurs lignes » depuis l'extérieur. */
  bulkRequest?: number;
  /** Ouvre le clavier dès l'affichage (« Ajouter une ligne »). */
  autoFocusInput?: boolean;
  /** Dit à la fenêtre quand le clavier est levé (pour masquer les boutons de validation). */
  onInputFocusChange?: (focused: boolean) => void;
  /** Affiche la dernière ligne saisie en premier, juste sous le champ. */
  newestFirst?: boolean;
  /** Place le champ de saisie sous la liste au lieu d'au-dessus. */
  entryAtBottom?: boolean;
  /** La disposition de la maquette Calcul list : champ avec « + » intégré, carte de ligne à pastille, feuille de détail compacte. */
  maquette?: boolean;
  /** Écrire les valeurs en 2K, 3M. */
  compactAmounts?: boolean;
  style?: StyleProp<ViewStyle>;
};

const parsePositiveInputValue = (value: string) => {
  const parsed = Number(value.replace(",", "."));
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const pointagePalette = {
  background: activePalette.background,
  surface: activePalette.background,
  surfaceSoft: activePalette.background,
  surfaceAlt: activePalette.surfaceSecondary,
  border: activePalette.border,
  borderSoft: activePalette.border,
  text: activePalette.text,
  subtle: activePalette.textMuted,
  success: activePalette.primary,
  successBright: activePalette.primary,
  warning: "#F5B24A",
  warningFill: "#D7CE53",
  trace: "#C48BFF",
  divider: activePalette.border,
  neutralAmount: activePalette.text,
  darkIcon: activePalette.primaryText,
} as const;

export function CashierListInput({
  items,
  draftInput,
  onDraftInputChange,
  onItemsChange,
  readOnly = false,
  showValidationActions = true,
  allowPartial = true,
  showAddButton = true,
  scrollableList = false,
  scrollListBottomPadding = 92,
  showBulkButton = true,
  bulkRequest,
  autoFocusInput,
  onInputFocusChange,
  newestFirst = false,
  entryAtBottom = false,
  maquette = false,
  compactAmounts = false,
  style,
}: CashierListInputProps) {
  const validationEnabled = showValidationActions;
  const isItemCompleted = (item: CashierLineItem | null | undefined) =>
    item?.priceValidated === true;
  const isItemActionToComplete = (item: CashierLineItem | null | undefined) =>
    item?.priceValidated === false;
  const [localInput, setLocalInput] = useState("");
  const [bulkH, setBulkH] = useState(0);
  const input = draftInput ?? localInput;
  const setInput = onDraftInputChange ?? setLocalInput;
  /** Ligne mère à laquelle rattacher les prochaines saisies (deux fois Entrée). */
  const [subParentId, setSubParentId] = useState<string | null>(null);
  /* Sortir d'une sous-liste : Entrée / Suivant deux fois sur un champ vide, ou toucher l'indication. */
  const [leaveArmed, setLeaveArmed] = useState(false);
  useEffect(() => { if (input.trim() || !subParentId) setLeaveArmed(false); }, [input, subParentId]);
  /* « Retour » (retour arrière) sur un champ vide, deux fois, quitte aussi la sous-liste. */
  const leaveOnBackspace = (e: { nativeEvent: { key: string } }) => {
    if (e.nativeEvent.key !== "Backspace" || !subParentId || input.trim()) return;
    if (leaveArmed) { setLeaveArmed(false); setSubParentId(null); } else setLeaveArmed(true);
  };
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkFull, setBulkFull] = useState(false);
  useEffect(() => {
    if (!autoFocusInput) return undefined;
    const id = setTimeout(() => inputRef.current?.focus(), 350);
    return () => clearTimeout(id);
  }, [autoFocusInput]);
  const bulkSeen = useRef(bulkRequest);
  useEffect(() => {
    if (bulkRequest === undefined || bulkRequest === bulkSeen.current) return;
    bulkSeen.current = bulkRequest;
    setBulkOpen(true);
  }, [bulkRequest]);
  const [ambiguityOptions, setAmbiguityOptions] = useState<CashierLineItem[] | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editQuantityInput, setEditQuantityInput] = useState("");
  const [editUnitPriceInput, setEditUnitPriceInput] = useState("");
  const [editPriceInput, setEditPriceInput] = useState("");
  const [undoSnapshot, setUndoSnapshot] = useState<{ items: CashierLineItem[]; label: string } | null>(null);
  useEffect(() => {
    if (!undoSnapshot) return;
    const timer = setTimeout(() => setUndoSnapshot(null), 6000);
    return () => clearTimeout(timer);
  }, [undoSnapshot]);
  const [editNameInput, setEditNameInput] = useState("");
  const [editNoteInput, setEditNoteInput] = useState("");
  const [editActionToComplete, setEditActionToComplete] = useState(false);
  const [editInitialQuantity, setEditInitialQuantity] = useState<number | null>(
    null,
  );
  const inputRef = useRef<LingTextInputRef | null>(null);
  const parsedItem = useMemo(() => parseCashierPurchase(input), [input]);
  const bulkParsedItems = useMemo(() => parseCashierPurchases(bulkText), [bulkText]);
  /* Lecture ligne par ligne : ce que l'application comprend de chaque ligne collée. */
  const bulkReading = useMemo(
    () => bulkText.split("\n").map((line, index) => ({ index, line, items: line.trim() ? parseCashierPurchases(line) : [] })),
    [bulkText],
  );
  const parsedEditedQuantity = useMemo(() => {
    return parsePositiveInputValue(editQuantityInput);
  }, [editQuantityInput]);
  const parsedEditedUnitPrice = useMemo(() => {
    return parsePositiveInputValue(editUnitPriceInput);
  }, [editUnitPriceInput]);
  const parsedEditedPrice = useMemo(() => {
    return parsePositiveInputValue(editPriceInput);
  }, [editPriceInput]);
  const hasValidEditedValues = Boolean(
    parsedEditedQuantity && parsedEditedUnitPrice && parsedEditedPrice,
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
  // Live preview of the current execution while the checkbox is active.
  const draftExecutionHistoryEntry = useMemo(() => {
    if (!validationEnabled || !editingItem || !editActionToComplete) {
      return null;
    }

    const quantity = parsedEditedQuantity ?? editingItem.quantity;
    const unitPrice = parsedEditedUnitPrice ?? editingItem.unitPrice;
    const total = parsedEditedPrice ?? editingItem.total;

    if (
      !Number.isFinite(quantity) ||
      !Number.isFinite(unitPrice) ||
      !Number.isFinite(total)
    ) {
      return null;
    }

    return buildCashierLineHistoryEntry(
      {
        ...editingItem,
        quantity,
        unitPrice,
        total,
        priceValidated: false,
      },
      editingItem.createdAt ?? new Date().toISOString(),
      editInitialQuantity ?? undefined,
    );
  }, [
    editActionToComplete,
    editInitialQuantity,
    editingItem,
    validationEnabled,
    parsedEditedPrice,
    parsedEditedQuantity,
    parsedEditedUnitPrice,
  ]);
  const formatItemNumber = (value: number) => {
    const rounded = Math.round(value * 100) / 100;
    return Number.isInteger(rounded)
      ? `${rounded}`
      : rounded.toFixed(2).replace(/\.?0+$/, "");
  };
  const getBaselineQuantity = (item: CashierLineItem) =>
    Number.isFinite(item.originalQuantity)
      ? (item.originalQuantity as number)
      : item.quantity;
  const getBaselineUnitPrice = (item: CashierLineItem) =>
    Number.isFinite(item.originalUnitPrice)
      ? (item.originalUnitPrice as number)
      : item.unitPrice;
  const getBaselineTotal = (item: CashierLineItem) =>
    Number.isFinite(item.originalTotal)
      ? (item.originalTotal as number)
      : item.total;
  const buildBaselineItem = (item: CashierLineItem): CashierLineItem => ({
    ...item,
    quantity: getBaselineQuantity(item),
    unitPrice: getBaselineUnitPrice(item),
    total: getBaselineTotal(item),
  });
  const updateCashierLineHistory = (
    history: CashierLineHistoryEntry[] | undefined,
    shouldAppend: boolean,
    nextEntry: CashierLineHistoryEntry,
  ) => {
    const currentHistory = history ?? [];

    if (shouldAppend) {
      return [...currentHistory, nextEntry];
    }

    return currentHistory.slice(0, Math.max(currentHistory.length - 1, 0));
  };
  const buildQuantityVariationLabel = (item: CashierLineItem) => {
    if (!Number.isFinite(item.originalQuantity)) {
      return null;
    }

    const baseQuantity = item.originalQuantity as number;
    if (Math.abs(item.quantity - baseQuantity) <= 0.0001) {
      return null;
    }

    const productLabel = formatCashierProductLabel(item.product);

    return `${formatItemNumber(item.quantity)}/${formatItemNumber(baseQuantity)} ${productLabel}`;
  };

  const buildVariationPrimaryLabel = (item: CashierLineItem) => {
    const baseQuantity = Number.isFinite(item.originalQuantity)
      ? (item.originalQuantity as number)
      : item.quantity;
    const productLabel = formatCashierProductLabel(item.product);

    return baseQuantity === 1
      ? productLabel
      : `${formatItemNumber(baseQuantity)} ${productLabel}`;
  };
  const buildBaselineFormulaLabel = (item: CashierLineItem) => {
    const productLabel = formatCashierProductLabel(item.product);
    const baselineQuantity = getBaselineQuantity(item);
    const baselineUnitPrice = getBaselineUnitPrice(item);
    const quantityPrefix =
      baselineQuantity === 1 ? "" : `${formatItemNumber(baselineQuantity)} `;
    const formulaLabel = `${quantityPrefix}${productLabel} de ${formatItemNumber(baselineUnitPrice)}`.trim();

    return formulaLabel || formatCashierLabel(buildBaselineItem(item)).trim();
  };
  const buildLineTitleLabel = (item: CashierLineItem) => {
    if (validationEnabled && isItemActionToComplete(item)) {
      return buildVariationPrimaryLabel(item);
    }

    if (getBaselineQuantity(item) === 1) {
      return formatCashierProductLabel(buildBaselineItem(item).product).trim();
    }

    return (
      formatCashierLabelWithoutPrice(buildBaselineItem(item)).trim() ||
      item.product.trim() ||
      "Produit"
    );
  };
  const buildLineSubtitleLabel = (item: CashierLineItem) => {
    if (validationEnabled && isItemActionToComplete(item)) {
      return (
        buildQuantityVariationLabel(item) ?? buildBaselineFormulaLabel(item)
      );
    }

    if (getBaselineQuantity(item) === 1) {
      return null;
    }

    return buildBaselineFormulaLabel(item);
  };
  const buildStatusIconName = (item: CashierLineItem) => {
    if (!validationEnabled) return null;
    if (isItemCompleted(item)) return "checkmark" as const;
    if (isItemActionToComplete(item)) return "alert" as const;
    return null;
  };

  useEffect(() => {
    const hasDuplicateFix = normalizedItems.some(
      (item, index) => item.id !== items[index]?.id,
    );

    if (hasDuplicateFix) {
      onItemsChange(normalizedItems);
    }
  }, [items, normalizedItems, onItemsChange]);

  const addResolvedItem = (item: CashierLineItem) => {
    const createdAt = new Date().toISOString();
    const parentId = subParentId ?? undefined;
    const nextItem = { ...item, createdAt, priceValidated: undefined, ...(parentId ? { parentId } : {}) };
    /* Dès qu'une ligne reçoit sa première sous-ligne, son montant devient la somme de ses sous-lignes. */
    const base = parentId && !normalizedItems.some((it) => it.parentId === parentId)
      ? normalizedItems.map((it) => (it.id === parentId ? { ...it, quantity: 1, unitPrice: 0, total: 0 } : it))
      : normalizedItems;
    onItemsChange(
      ensureUniqueCashierItemIds(
        validationEnabled
          ? [nextItem, ...base]
          : [...base, nextItem],
      ),
    );
    setInput("");
    setAmbiguityOptions(null);
    setTimeout(() => inputRef.current?.focus(), 0);
  };

  const handleAdd = () => {
    if (readOnly) return;
    if (!parsedItem) {
      /* Entrée sur un champ vide : la saisie suivante devient une sous-ligne de la dernière ligne. */
      if (input.trim()) return;
      if (subParentId) {
        if (leaveArmed) { setLeaveArmed(false); setSubParentId(null); } else setLeaveArmed(true);
        return;
      }
      const last = validationEnabled ? normalizedItems[0] : normalizedItems[normalizedItems.length - 1];
      if (last) setSubParentId(last.parentId ?? last.id);
      return;
    }
    const alternatives = getCashierPurchaseAlternatives(input);
    if (alternatives.length > 1) {
      setAmbiguityOptions(alternatives);
      return;
    }
    addResolvedItem(parsedItem);
  };

  const handleCloseActions = () => {
    setActiveItemId(null);
  };

  const handleOpenActions = (id: string) => {
    if (readOnly) return;
    setActiveItemId(id);
  };

  const handleStartEditForItem = (item: CashierLineItem) => {
    if (readOnly) return;

    setActiveItemId(null);
    setEditQuantityInput(`${item.quantity}`);
    setEditUnitPriceInput(`${item.unitPrice}`);
    setEditPriceInput(`${item.total}`);
    setEditNameInput(item.product);
    setEditNoteInput(item.note ?? "");
    setEditInitialQuantity(item.quantity);
    setEditActionToComplete(allowPartial&&isItemActionToComplete(item));
    setEditingItemId(item.id);
  };

  const handleToggleValidateActiveItem = () => {
    if (!validationEnabled) return;
    if (readOnly) return;
    if (!activeItem) return;
    const nextValidated = isItemCompleted(activeItem) ? undefined : true;
    const timestamp = new Date().toISOString();

    onItemsChange(
      ensureUniqueCashierItemIds(
        normalizedItems.map((item) =>
          item.id === activeItem.id
            ? {
                ...item,
                priceValidated: nextValidated,
                executionHistory: updateCashierLineHistory(
                  item.executionHistory,
                  nextValidated === true,
                  buildCashierLineHistoryEntry(
                    {
                      ...item,
                      priceValidated: nextValidated,
                    },
                    timestamp,
                  ),
                ),
              }
            : item,
        ),
      ),
    );
    handleCloseActions();
  };

  const handleToggleValidateItem = (targetItem: CashierLineItem) => {
    if (!validationEnabled) return;
    if (readOnly) return;
    if (!isItemCompleted(targetItem)) {
      setUndoSnapshot({ items: normalizedItems, label: `${formatCashierProductLabel(targetItem.product)} pointé · ${formatCashierAmount(targetItem.total, targetItem.currency)}` });
    }
    const nextValidated = isItemCompleted(targetItem) ? undefined : true;
    const timestamp = new Date().toISOString();

    onItemsChange(
      ensureUniqueCashierItemIds(
        normalizedItems.map((item) => {
          if (item.id !== targetItem.id) return item;

          const restoredItem = buildBaselineItem(item);
          const nextItem = {
            ...restoredItem,
            priceValidated: nextValidated,
            pointedAt: nextValidated === true ? timestamp : undefined,
          };

          return {
            ...nextItem,
            executionHistory: updateCashierLineHistory(
              item.executionHistory,
              nextValidated === true,
              buildCashierLineHistoryEntry(nextItem, timestamp),
            ),
          };
        }),
      ),
    );
  };

  const handleDeleteActiveItem = () => {
    if (readOnly) return;
    if (!activeItem) return;

    onItemsChange(normalizedItems.filter((item) => item.id !== activeItem.id && item.parentId !== activeItem.id));
    handleCloseActions();
  };

  const handleStartEdit = () => {
    if (readOnly) return;
    if (!activeItem) return;

    setEditQuantityInput(`${activeItem.quantity}`);
    setEditUnitPriceInput(`${activeItem.unitPrice}`);
    setEditPriceInput(`${activeItem.total}`);
    setEditNameInput(activeItem.product);
    setEditNoteInput(activeItem.note ?? "");
    setEditInitialQuantity(activeItem.quantity);
    setEditActionToComplete(
      validationEnabled && allowPartial ? isItemActionToComplete(activeItem) : false,
    );
    setEditingItemId(activeItem.id);
    handleCloseActions();
  };

  const handleDeleteEditingItem = () => {
    if (readOnly || !editingItem) return;
    onItemsChange(normalizedItems.filter((item) => item.id !== editingItem.id));
    handleCloseEdit();
  };

  const handleCloseEdit = () => {
    setEditingItemId(null);
    setEditQuantityInput("");
    setEditUnitPriceInput("");
    setEditPriceInput("");
    setEditNameInput("");
    setEditNoteInput("");
    setEditActionToComplete(false);
    setEditInitialQuantity(null);
  };

  const handleEditQuantityChange = (value: string) => {
    setEditQuantityInput(value);

    const nextQuantity = parsePositiveInputValue(value);
    const currentUnitPrice = parsePositiveInputValue(editUnitPriceInput);

    if (!nextQuantity || !currentUnitPrice) return;
    const nextTotal = nextQuantity * currentUnitPrice;
    const baselineTotal = Number.isFinite(editingItem?.originalTotal)
      ? (editingItem?.originalTotal as number)
      : (editingItem?.total ?? nextTotal);
    if (validationEnabled && allowPartial) {
      setEditActionToComplete(nextTotal < baselineTotal - 0.0001);
    }
    setEditPriceInput(formatItemNumber(nextTotal));
  };

  const handleEditUnitPriceChange = (value: string) => {
    setEditUnitPriceInput(value);

    const currentQuantity = parsePositiveInputValue(editQuantityInput);
    const nextUnitPrice = parsePositiveInputValue(value);

    if (!currentQuantity || !nextUnitPrice) return;
    const nextTotal = currentQuantity * nextUnitPrice;
    const baselineTotal = Number.isFinite(editingItem?.originalTotal)
      ? (editingItem?.originalTotal as number)
      : (editingItem?.total ?? nextTotal);
    if (validationEnabled && allowPartial) {
      setEditActionToComplete(nextTotal < baselineTotal - 0.0001);
    }
    setEditPriceInput(formatItemNumber(nextTotal));
  };

  const handleEditTotalChange = (value: string) => {
    setEditPriceInput(value);

    const currentQuantity = parsePositiveInputValue(editQuantityInput);
    const nextTotal = parsePositiveInputValue(value);

    if (!currentQuantity || !nextTotal) return;
    const baselineTotal = Number.isFinite(editingItem?.originalTotal)
      ? (editingItem?.originalTotal as number)
      : (editingItem?.total ?? nextTotal);
    if (validationEnabled && allowPartial) {
      setEditActionToComplete(nextTotal < baselineTotal - 0.0001);
    }
    setEditUnitPriceInput(formatItemNumber(nextTotal / currentQuantity));
  };

  const handleSaveEdit = () => {
    if (readOnly) return;
    if (
      !editingItem ||
      !parsedEditedQuantity ||
      !parsedEditedUnitPrice ||
      !parsedEditedPrice
    )
      return;

    const baselineQuantity = Number.isFinite(editingItem.originalQuantity)
      ? (editingItem.originalQuantity as number)
      : editingItem.quantity;
    const baselineUnitPrice = Number.isFinite(editingItem.originalUnitPrice)
      ? (editingItem.originalUnitPrice as number)
      : editingItem.unitPrice;
    const baselineTotal = Number.isFinite(editingItem.originalTotal)
      ? (editingItem.originalTotal as number)
      : editingItem.total;
    const nextQuantity = parsedEditedQuantity;
    let nextUnitPrice = parsedEditedUnitPrice;
    const nextTotal = parsedEditedPrice;
    const computedTotal = nextQuantity * nextUnitPrice;

    // Keep price fields coherent: if total was adjusted independently,
    // derive the unit price from quantity and total.
    if (Math.abs(nextTotal - computedTotal) > 0.0001) {
      nextUnitPrice = nextQuantity > 0 ? nextTotal / nextQuantity : nextTotal;
    }
    const shouldKeepDelta =
      Math.abs(nextQuantity - baselineQuantity) > 0.0001 ||
      Math.abs(nextUnitPrice - baselineUnitPrice) > 0.0001 ||
      Math.abs(nextTotal - baselineTotal) > 0.0001;
    const timestamp = new Date().toISOString();

    onItemsChange(
      ensureUniqueCashierItemIds(
        normalizedItems.map((item) =>
          item.id === editingItem.id
            ? {
                ...item,
                id: item.id,
                createdAt: item.createdAt ?? new Date().toISOString(),
                quantity: nextQuantity,
                unitPrice: nextUnitPrice,
                total: nextTotal,
                product: editNameInput.trim() || item.product,
                note: editNoteInput.trim() || undefined,
                rawText: `${nextQuantity} ${editNameInput.trim() || item.product} ${nextTotal}`,
                ...(validationEnabled
                  ? {
                      priceValidated: editActionToComplete ? false : undefined,
                      executionHistory: updateCashierLineHistory(
                        item.executionHistory,
                        editActionToComplete,
                        buildCashierLineHistoryEntry(
                          {
                            ...item,
                            quantity: nextQuantity,
                            unitPrice: nextUnitPrice,
                            total: nextTotal,
                          },
                          timestamp,
                          baselineQuantity,
                        ),
                      ),
                    }
                  : {
                      priceValidated: undefined,
                      executionHistory: item.executionHistory,
                    }),
                ...(shouldKeepDelta
                  ? {
                      originalQuantity: baselineQuantity,
                      originalUnitPrice: baselineUnitPrice,
                      originalTotal: baselineTotal,
                    }
                  : {
                      originalQuantity: undefined,
                      originalUnitPrice: undefined,
                      originalTotal: undefined,
                    }),
              }
            : item,
        ),
      ),
    );
    handleCloseEdit();
  };

  /** Les sous-lignes se rangent sous leur mère, dans l'ordre de saisie. */
  const orderedItems = (() => {
    const parents = normalizedItems.filter((it) => !it.parentId);
    const ordered = (newestFirst ? [...parents].reverse() : parents);
    return ordered.flatMap((parent) => [parent, ...normalizedItems.filter((it) => it.parentId === parent.id)]);
  })();
  /** Somme des sous-lignes d'une ligne mère, si elle en a. */
  const subTotalOf = (id: string) => {
    const kids = normalizedItems.filter((it) => it.parentId === id);
    return kids.length ? kids.reduce((sum, it) => sum + (Number(it.total) || 0), 0) : null;
  };

  const renderLineItems = () =>
    orderedItems.map((item, index) => {
      const isSub = Boolean(item.parentId);
      if (maquette && validationEnabled) {
        /* Carte de ligne du modèle Calcul pointage : cercle ✓ / !, nom et trace, montant coloré. */
        const done = isItemCompleted(item);
        const part = isItemActionToComplete(item);
        const planned = getBaselineTotal(item);
        const got = Number(item.total) || 0;
        const time = item.pointedAt ? new Date(item.pointedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
        const sub = part ? `${formatCashierAmount(got, item.currency)} sur ${formatCashierAmount(planned, item.currency)} · reste ${formatCashierAmount(Math.max(0, planned - got), item.currency)}` : done && time ? `Pointé à ${time}` : '';
        const tone = done ? activePalette.success : part ? activePalette.warning : activePalette.text;
        return (
          <View key={item.id} style={[styles.mqLine, index === 0 && { borderTopWidth: 0 }]}>
            <Pressable accessibilityLabel={`Valider la ligne ${item.rawText}`} disabled={readOnly} onPress={() => handleToggleValidateItem(item)}>
              <View style={[styles.mqCircle, done && { backgroundColor: activePalette.success, borderColor: activePalette.success }, part && { backgroundColor: activePalette.warning, borderColor: activePalette.warning }]}>
                <Text style={[styles.mqCircleText, (done || part) && { color: '#FFFFFF' }]}>{done ? '✓' : part ? '!' : ''}</Text>
              </View>
            </Pressable>
            <Pressable accessibilityLabel={`Ouvrir la ligne ${item.rawText}`} disabled={readOnly} onPress={() => handleStartEditForItem(item)} style={[styles.mqText, { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: '100%' }]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={styles.mqName}>{formatCashierProductLabel(item.product).trim() || buildLineTitleLabel(item)}</Text>
                {sub ? <Text numberOfLines={1} style={[styles.mqSmall, part && { color: activePalette.warning, fontWeight: '700' }]}>{sub}</Text> : null}
              </View>
              <Text numberOfLines={1} style={[styles.mqAmount, { color: tone }]}>{formatCashierAmount(part ? got : planned, item.currency)}</Text>
            </Pressable>
          </View>
        );
      }
      if (maquette && !validationEnabled) {
        const kids = isSub ? 0 : normalizedItems.filter((it) => it.parentId === item.id).length;
        const total = isSub ? Number(item.total) || 0 : subTotalOf(item.id) ?? getBaselineTotal(item);
        const order = normalizedItems.filter((it) => !it.parentId).findIndex((it) => it.id === item.id) + 1;
        const time = item.createdAt ? new Date(item.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
        const hasQty = !isSub && getBaselineQuantity(item) !== 1;
        const sub = kids
          ? `${kids} sous-ligne${kids > 1 ? 's' : ''}${time ? ` · ${time}` : ''}`
          : hasQty
            ? `${formatItemNumber(getBaselineQuantity(item))} × ${formatItemNumber(getBaselineUnitPrice(item))}`
            : time ? `Ajouté à ${time}` : '';
        const name = isSub ? (item.product ?? '').trim() : (kids || !hasQty ? formatCashierProductLabel(item.product).trim() : buildLineTitleLabel(item));
        return (
          <Pressable key={item.id} accessibilityLabel={`Ouvrir la ligne ${item.rawText}`} disabled={readOnly} onPress={() => handleStartEditForItem(item)}
            style={[styles.mqLine, index === 0 && { borderTopWidth: 0 }, isSub && styles.mqLineSub]}>
            {isSub ? <Text style={styles.mqSubMark}>└</Text> : <View style={styles.mqCircle}><Text style={styles.mqCircleText}>{order}</Text></View>}
            <View style={styles.mqText}>
              <Text numberOfLines={2} style={[styles.mqName, isSub && { fontSize: 13.5, fontWeight: '700' }, (name || '').length > 22 && { fontSize: isSub ? 12.5 : 13, lineHeight: isSub ? 16 : 17 }]}>{name || 'Produit'}</Text>
              {!isSub && sub ? <Text numberOfLines={1} style={styles.mqSmall}>{sub}</Text> : null}
            </View>
            <View style={styles.mqValue}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.mqAmount, isSub && { fontSize: 13.5, fontWeight: '700' }]}>{formatAmountStyle(total, compactAmounts ? 'compact' : 'full', item.currency)}</Text>
            </View>
          </Pressable>
        );
      }
      const childrenTotal = isSub ? null : subTotalOf(item.id);
      const baselineTotal = getBaselineTotal(item);
      const titleLabel = buildLineTitleLabel(item);
      const traceLabel = buildLineSubtitleLabel(item);
      const statusIconName = buildStatusIconName(item);
      const isPartial = validationEnabled && isItemActionToComplete(item);
      const isDone = validationEnabled && isItemCompleted(item);
      const amountStyle = validationEnabled
        ? isDone
          ? styles.lineAmountDone
          : isPartial
            ? styles.lineAmountPartial
            : styles.lineAmount
        : styles.lineAmount;

      return (
        <View key={item.id} style={[styles.lineRow, isSub && styles.lineRowSub]}>
          {isSub ? <View style={styles.lineSubMark} /> : null}
          {validationEnabled ? (
            <Pressable
              accessibilityLabel={`Valider la ligne ${item.rawText}`}
              disabled={readOnly}
              onPress={() => handleToggleValidateItem(item)}
              style={styles.lineStatusButton}
            >
              <View
                style={[
                  styles.lineValidationIcon,
                  isDone && styles.lineValidationIconDone,
                  isPartial && styles.lineValidationIconPartial,
                ]}
              >
                {statusIconName ? (
                  <Ionicons
                    name={statusIconName}
                    size={12}
                    color={isPartial ? "#17110A" : pointagePalette.text}
                  />
                ) : null}
              </View>
            </Pressable>
          ) : (
            <Pressable
              accessibilityLabel={`Ouvrir les actions pour la ligne ${item.rawText}`}
              accessibilityHint={
                readOnly
                  ? "Lecture seule"
                  : "Appuyez pour modifier ou supprimer cette ligne"
              }
              disabled={readOnly}
              onPress={() => handleStartEditForItem(item)}
              style={styles.lineStatusPlaceholder}
            >
              <Text style={styles.lineStatusNumber}>{isSub ? '' : `${index + 1}.`}</Text>
            </Pressable>
          )}

          <Pressable
            accessibilityLabel={`Ouvrir les actions pour la ligne ${item.rawText}`}
            accessibilityHint={
              readOnly
                ? "Lecture seule"
                : "Appuyez pour modifier ou supprimer cette ligne"
            }
            disabled={readOnly}
            onPress={() => handleStartEditForItem(item)}
            style={styles.lineContent}
          >
            <View style={styles.lineTextBlock}>
              <Text style={styles.lineLabel}>{titleLabel}</Text>
              {(() => {
                const kids = childrenTotal === null ? 0 : normalizedItems.filter((it) => it.parentId === item.id).length;
                const parts = [
                  kids ? `${kids} sous-ligne${kids > 1 ? 's' : ''}` : traceLabel,
                  isDone && item.pointedAt ? `Pointé à ${new Date(item.pointedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : null,
                  item.note,
                ].filter(Boolean);
                return parts.length ? <Text style={styles.lineSubLabel}>{parts.join(' · ')}</Text> : null;
              })()}
            </View>
            <View style={styles.lineAmountBlock}>
              <Text style={amountStyle}>
                {formatCashierAmount(childrenTotal ?? baselineTotal, item.currency)}
              </Text>
              {isPartial ? (
                <Text style={styles.lineTraceAmount}>
                  {formatCashierAmount(item.total, item.currency)}
                </Text>
              ) : null}
            </View>
          </Pressable>
        </View>
      );
    });

  const [mqFocus, setMqFocus] = useState(false);
  const entryBlock = (
        <>
          {subParentId ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Revenir à la liste principale" onPress={() => { setLeaveArmed(false); setSubParentId(null); }} style={[styles.subHint, leaveArmed && { borderColor: pointagePalette.successBright, borderWidth: 1 }]}>
              <Ionicons name="return-down-forward-outline" size={13} color={pointagePalette.successBright} />
              <Text style={styles.subHintText} numberOfLines={1}>
                {leaveArmed
                  ? "Encore Entrée pour revenir à la liste · ou touchez ici"
                  : `Sous-liste de « ${(normalizedItems.find((it) => it.id === subParentId)?.product ?? '').trim()} » · Entrée 2 fois ou touchez ici pour revenir`}
              </Text>
            </Pressable>
          ) : null}
          {maquette ? (
            <View style={[styles.mqField, mqFocus && styles.mqFieldOn]}>
              <TextInput
                ref={inputRef}
                effect="none"
                onFocus={() => {
                  setMqFocus(true);
                  onInputFocusChange?.(true);
                  /* La zone de saisie reste toujours visible, même clavier levé. */
                  if (Platform.OS === "web") setTimeout(() => (inputRef.current as unknown as { scrollIntoView?: (o: object) => void })?.scrollIntoView?.({ block: "center", behavior: "smooth" }), 320);
                }}
                onBlur={() => { setMqFocus(false); onInputFocusChange?.(false); }}
                value={input}
                onChangeText={setInput}
                blurOnSubmit={false}
                onSubmitEditing={handleAdd}
                onKeyPress={leaveOnBackspace}
                placeholder={subParentId ? "Nom et montant" : validationEnabled ? "Saisir librement ici" : "Nom et montant, puis Entrée"}
                placeholderTextColor={activePalette.textMuted}
                returnKeyType="next"
                style={styles.mqInput}
                // @ts-expect-error dataSet n'existe que sur react-native-web : sert à la règle CSS de la fenêtre compacte
                dataSet={{ lingCompact: "1" }}
              />
              <Pressable accessibilityLabel="Ajouter la ligne" disabled={!parsedItem} onPress={handleAdd} style={styles.mqPlus}>
                <Text style={{ color: activePalette.primaryText, fontSize: 17, fontWeight: "700", lineHeight: 20 }}>+</Text>
              </Pressable>
            </View>
          ) : (
          <View style={styles.inputRow}>
            <TextInput
              ref={inputRef}
              value={input}
              onChangeText={setInput}
              blurOnSubmit={false}
              onSubmitEditing={handleAdd}
              placeholder={subParentId ? "Nom et montant" : "Saisir librement ici"}
              placeholderTextColor={pointagePalette.subtle}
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
              <Ionicons name="add" size={20} color={pointagePalette.darkIcon} />
            </Pressable>
          </View>
          )}
          {showBulkButton ? (
            <Pressable onPress={() => setBulkOpen(true)} style={styles.bulkButton}>
              <Ionicons name="documents-outline" size={14} color={pointagePalette.successBright} />
              <Text style={styles.bulkButtonText}>Coller plusieurs lignes</Text>
            </Pressable>
          ) : null}

          {parsedItem ? (
            <View style={styles.previewRow}>
              <View style={styles.previewTextBlock}>
                <Text style={styles.previewLabel}>
                  {parsedItem.quantity !== 1
                    ? formatCashierProductLabel(parsedItem.product)
                    : formatCashierLabel(parsedItem)}
                </Text>
                <Text style={styles.previewSubLabel}>
                  {parsedItem.quantity !== 1
                    ? `${formatItemNumber(parsedItem.quantity)} × ${formatItemNumber(parsedItem.unitPrice)} · `
                    : ''}
                  {formatCashierLineDateTime()}
                </Text>
              </View>
              <Text style={styles.previewAmount}>
                {formatCashierAmount(parsedItem.total, parsedItem.currency)}
              </Text>
            </View>
          ) : null}
        </>
      );

  const listBlock = !items.length ? null : scrollableList ? (
          <ScrollView
            automaticallyAdjustKeyboardInsets
            nestedScrollEnabled
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
            style={styles.linesScrollView}
            contentContainerStyle={[
              styles.linesScrollContent,
              { paddingBottom: scrollListBottomPadding },
            ]}
          >
            <View style={[styles.lines, maquette && styles.mqLines]}>{renderLineItems()}</View>
          </ScrollView>
        ) : (
          <View style={[styles.lines, maquette && styles.mqLines]}>{renderLineItems()}</View>
        );

  return (
    <View
      style={[
        styles.wrapper,
        scrollableList && styles.wrapperScrollable,
        style,
      ]}
    >
      {readOnly || !showAddButton || entryAtBottom ? null : entryBlock}
      {undoSnapshot ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: activePalette.text, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 11 }}>
          <Text style={{ flex: 1, color: activePalette.background, fontWeight: '700', fontSize: 13 }}>{undoSnapshot.label}</Text>
          <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { const snapshot = undoSnapshot; setUndoSnapshot(null); onItemsChange(snapshot.items); }}>
            <Text style={{ color: activePalette.primary, fontWeight: '800' }}>Annuler</Text>
          </Pressable>
        </View>
      ) : null}
      {listBlock}
      {readOnly || !showAddButton || !entryAtBottom ? null : entryBlock}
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
              <View style={styles.modalHeaderRow}>
                <Text style={styles.modalTitle}>Action sur la ligne</Text>
                <Pressable
                  accessibilityLabel="Supprimer la ligne"
                  onPress={handleDeleteActiveItem}
                  style={styles.modalHeaderIconButton}
                >
                  <Ionicons name="trash-outline" size={16} color={activePalette.danger}/>
                </Pressable>
              </View>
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
                  color={pointagePalette.text}
                />
                <Text style={styles.modalActionText}>Modifier</Text>
              </Pressable>
              {validationEnabled ? (
                <Pressable
                  style={[styles.modalAction, styles.modalActionEmphasis]}
                  onPress={handleToggleValidateActiveItem}
                >
                  <Ionicons
                    name={
                      isItemCompleted(activeItem)
                        ? "close-circle-outline"
                        : isItemActionToComplete(activeItem)
                          ? "alert-circle"
                          : "ellipse-outline"
                    }
                    size={18}
                    color={
                      isItemCompleted(activeItem)
                        ? pointagePalette.darkIcon
                        : isItemActionToComplete(activeItem)
                          ? pointagePalette.warning
                          : pointagePalette.subtle
                    }
                  />
                  <Text style={styles.modalActionEmphasisText}>
                    {isItemCompleted(activeItem)
                      ? "Marquer non effectue"
                      : "Effectuer"}
                  </Text>
                  <View style={styles.modalActionBadge}>
                    <Text style={styles.modalActionBadgeText}>
                      {isItemCompleted(activeItem) ? "Fait" : "A faire"}
                    </Text>
                  </View>
                </Pressable>
              ) : null}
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
              {maquette && !validationEnabled ? (
                <View style={styles.mqSheet}>
                  <View style={styles.mqGrab} />
                  <TextInput value={editNameInput} onChangeText={setEditNameInput} placeholder="Nom" placeholderTextColor={activePalette.textMuted} style={styles.mqSheetTitle} />
                  <View style={styles.mqFlds}>
                    {([['Qté', editQuantityInput, handleEditQuantityChange], ['Prix unitaire', editUnitPriceInput, handleEditUnitPriceChange], ['Total', editPriceInput, handleEditTotalChange]] as const).map(([label, value, onChange]) => (
                      <View key={label} style={styles.mqFld}>
                        <Text style={styles.mqFldLabel}>{label}</Text>
                        <TextInput value={value} onChangeText={onChange} keyboardType="numeric" style={styles.mqFldInput} />
                      </View>
                    ))}
                  </View>
                  <View style={styles.mqFlds}>
                    <View style={[styles.mqFld, { flex: 1 }]}>
                      <Text style={styles.mqFldLabel}>Date</Text>
                      <Text style={[styles.mqFldInput, { fontSize: 13.5 }]}>{editingItem?.createdAt ? formatHumanDate(editingItem.createdAt) : formatHumanDate(new Date().toISOString())}</Text>
                    </View>
                    <View style={[styles.mqFld, { flex: 1.3 }]}>
                      <Text style={styles.mqFldLabel}>Observation</Text>
                      <TextInput value={editNoteInput} onChangeText={setEditNoteInput} placeholder="Facultatif" placeholderTextColor={activePalette.textMuted} style={[styles.mqFldInput, { fontSize: 13.5, fontWeight: '600' }]} />
                    </View>
                  </View>
                  <View style={styles.mqBtns}>
                    <Pressable accessibilityLabel="Supprimer la ligne" onPress={handleDeleteEditingItem} style={[styles.mqBtn, { borderColor: activePalette.danger }]}>
                      <Text style={[styles.mqBtnText, { color: activePalette.danger }]}>Supprimer</Text>
                    </Pressable>
                    <Pressable disabled={!hasValidEditedValues} onPress={handleSaveEdit} style={[styles.mqBtn, { backgroundColor: activePalette.primary, borderColor: activePalette.primary }, !hasValidEditedValues && { opacity: 0.45 }]}>
                      <Text style={[styles.mqBtnText, { color: activePalette.primaryText }]}>Enregistrer</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
              <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>{validationEnabled ? "Executer" : "Modifier la ligne"}</Text>
              <TextInput
                value={editNameInput}
                onChangeText={setEditNameInput}
                placeholder="Nom"
                placeholderTextColor={pointagePalette.subtle}
                style={styles.modalInput}
              />
              <TextInput
                value={editNoteInput}
                onChangeText={setEditNoteInput}
                placeholder="Observation (facultatif)"
                placeholderTextColor={pointagePalette.subtle}
                style={styles.modalInput}
              />
              {activeItem ? (
                <View style={styles.modalDateRow}>
                  <Text style={styles.modalDateLabel}>DATE DE LA LIGNE</Text>
                  <Text style={styles.modalDateValue}>
                    {activeItem.createdAt
                      ? `${formatHumanDate(activeItem.createdAt)} · ${formatClockTime(activeItem.createdAt)}`
                      : formatCashierLineDateTime()}
                  </Text>
                </View>
              ) : null}
              <View style={styles.modalInputRow}>
                <TextInput
                  autoFocus
                  value={editQuantityInput}
                  onChangeText={handleEditQuantityChange}
                  placeholder="Qté"
                  placeholderTextColor={pointagePalette.subtle}
                  keyboardType="numeric"
                  style={[styles.modalInput, styles.modalInputThird]}
                />
                <TextInput
                  value={editUnitPriceInput}
                  onChangeText={handleEditUnitPriceChange}
                  placeholder="PU"
                  placeholderTextColor={pointagePalette.subtle}
                  keyboardType="numeric"
                  style={[styles.modalInput, styles.modalInputThird]}
                />
                <TextInput
                  value={editPriceInput}
                  onChangeText={handleEditTotalChange}
                  placeholder="Total"
                  placeholderTextColor={pointagePalette.subtle}
                  keyboardType="numeric"
                  style={[styles.modalInput, styles.modalInputThird]}
                />
              </View>
              {validationEnabled && allowPartial ? (
                <>
                  <Pressable
                    onPress={() => setEditActionToComplete((current) => !current)}
                    style={styles.modalCheckRow}
                  >
                    <Ionicons
                      name={editActionToComplete ? "checkbox" : "square-outline"}
                      size={18}
                      color={
                        editActionToComplete
                          ? pointagePalette.warning
                          : pointagePalette.subtle
                      }
                    />
                    <Text style={styles.modalCheckLabel}>
                      Action à compléter
                    </Text>
                  </Pressable>
                  {editActionToComplete &&
                  editingItem &&
                  ((editingItem.executionHistory?.length ?? 0) > 0 ||
                    draftExecutionHistoryEntry) ? (
                    <View style={styles.historyCard}>
                      <Text style={styles.historyTitle}>
                        Exécutions réalisées
                      </Text>
                      {draftExecutionHistoryEntry ? (
                        <View style={styles.historyRow}>
                          <View style={styles.historyDot} />
                          <View style={styles.historyCopy}>
                            <Text style={styles.historyLabel}>
                              {draftExecutionHistoryEntry.label}
                            </Text>
                          </View>
                          <Text style={styles.historyAmount}>
                            {formatCashierAmount(
                              draftExecutionHistoryEntry.amount,
                              draftExecutionHistoryEntry.currency,
                            )}
                          </Text>
                        </View>
                      ) : null}
                      {(editingItem.executionHistory ?? []).map((entry) => (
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
                </>
              ) : null}
              <View style={styles.modalButtonRow}>
                <Pressable
                  accessibilityLabel="Supprimer la ligne"
                  style={styles.modalSecondaryButton}
                  onPress={handleDeleteEditingItem}
                >
                  <Text style={[styles.modalSecondaryButtonText, { color: activePalette.danger }]}>Supprimer</Text>
                </Pressable>
                <Pressable
                  style={styles.modalSecondaryButton}
                  onPress={handleCloseEdit}
                >
                  <Text style={styles.modalSecondaryButtonText}>Annuler</Text>
                </Pressable>
                <Pressable
                  disabled={!hasValidEditedValues}
                  onPress={handleSaveEdit}
                  style={[
                    styles.modalPrimaryButton,
                    !hasValidEditedValues && styles.modalPrimaryButtonDisabled,
                  ]}
                >
                  <Text style={styles.modalPrimaryButtonText}>Enregistrer</Text>
                </Pressable>
              </View>
              </View>
              )}
            </KeyboardAvoidingView>
          </View>
        </Modal>
      )}

      <Modal visible={Boolean(ambiguityOptions)} transparent animationType="fade" onRequestClose={() => setAmbiguityOptions(null)}>
        <View style={styles.bulkOverlay}>
          <Pressable style={styles.bulkBackdrop} onPress={() => setAmbiguityOptions(null)} />
          <View style={styles.ambiguitySheet}>
            <Text style={styles.bulkTitle}>Interprétation ambiguë</Text>
            <Text style={styles.bulkHint}>Cette saisie peut signifier deux choses. Choisissez la bonne.</Text>
            {(ambiguityOptions ?? []).map((option, index) => (
              <Pressable key={`${option.id}-${index}`} onPress={() => addResolvedItem(option)} style={styles.ambiguityOption}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.ambiguityLabel}>
                    {index === 0 ? `${option.quantity} × ${formatCashierAmount(option.unitPrice, option.currency)}` : 'Montant direct'}
                  </Text>
                  <Text style={styles.bulkHint}>{formatCashierAmount(option.total, option.currency)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={pointagePalette.subtle} />
              </Pressable>
            ))}
            <Pressable onPress={() => setAmbiguityOptions(null)} style={styles.bulkCancel}><Text style={styles.bulkCancelText}>Annuler</Text></Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={bulkOpen && bulkFull} animationType="fade" onRequestClose={() => setBulkFull(false)}>
        <View style={styles.fullRoot}>
          <View style={styles.fullBar}>
            <Pressable onPress={() => setBulkFull(false)} style={styles.bulkCancel}><Text style={styles.bulkCancelText}>‹ Réduire</Text></Pressable>
            <Text style={[styles.bulkTitle, { flex: 1, textAlign: "center" }]}>Corriger les lignes collées</Text>
            <Pressable
              disabled={!bulkParsedItems.length}
              onPress={() => {
                if (!bulkParsedItems.length) return;
                onItemsChange(ensureUniqueCashierItemIds([...items, ...bulkParsedItems.map((item) => ({ ...item, createdAt: new Date().toISOString() }))]));
                setBulkText("");
                setBulkFull(false);
                setBulkOpen(false);
              }}
              style={[styles.bulkAdd, !bulkParsedItems.length && styles.bulkAddDisabled]}
            >
              <Text style={styles.bulkAddText}>Ajouter {bulkParsedItems.length || ""}</Text>
            </Pressable>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.fullCols} keyboardShouldPersistTaps="handled">
            <View style={styles.fullCol}>
              <Text style={styles.fullLabel}>CORRECTION · le texte collé</Text>
              <TextInput
                value={bulkText}
                onChangeText={setBulkText}
                multiline
                autoFocus
                placeholder={"Pain 3 150\nTransport 15000\nRiz 2K"}
                placeholderTextColor={pointagePalette.subtle}
                onContentSizeChange={(e) => setBulkH(Math.ceil(e.nativeEvent.contentSize.height))}
                scrollEnabled={false}
                style={[styles.bulkInput, { height: Math.max(bulkH + 24, 320) }]}
              />
            </View>
            <View style={styles.fullCol}>
              <Text style={styles.fullLabel}>VALIDATION · ce que l’application comprend</Text>
              <View style={{ gap: 6 }}>
                {bulkReading.filter((r) => r.line.trim()).map((r) => (
                  <View key={r.index} style={[styles.fullRow, !r.items.length && styles.fullRowBad]}>
                    <Text style={styles.fullN}>{r.index + 1}</Text>
                    {r.items.length ? (
                      <View style={{ flex: 1, minWidth: 0 }}>
                        {r.items.map((it, k) => (
                          <View key={`${it.id}-${k}`} style={{ flexDirection: "row", justifyContent: "space-between", gap: 6 }}>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.bulkPreviewProduct} numberOfLines={1}>{formatCashierProductLabel(it.product)}</Text>
                              {it.quantity !== 1 ? <Text style={styles.bulkHint}>{formatItemNumber(it.quantity)} × {formatItemNumber(it.unitPrice)}</Text> : null}
                            </View>
                            <Text style={styles.bulkPreviewAmount}>{formatCashierAmount(it.total, it.currency)}</Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <Text style={[styles.bulkHint, { flex: 1, color: pointagePalette.warning ?? "#E39B2D" }]} numberOfLines={2}>Non compris : « {r.line.trim()} » — ajoutez un montant</Text>
                    )}
                  </View>
                ))}
              </View>
              <Text style={styles.bulkPreviewTitle}>{bulkParsedItems.length} ligne(s) · total {formatCashierAmount(bulkParsedItems.reduce((n, it) => n + it.total, 0))}</Text>
            </View>
          </ScrollView>
        </View>
      </Modal>
      <Modal visible={bulkOpen && !bulkFull} transparent animationType="slide" onRequestClose={() => setBulkOpen(false)}>
        <View style={styles.bulkOverlay}>
          <Pressable style={styles.bulkBackdrop} onPress={() => setBulkOpen(false)} />
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.bulkSheet}>
            <View style={styles.bulkHandle} />
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
              <Text style={styles.bulkTitle}>Coller plusieurs lignes</Text>
              <Pressable onPress={() => setBulkFull(true)} accessibilityLabel="Agrandir en plein écran" style={styles.bulkExpand}>
                <Text style={styles.bulkExpandText}>⤢ Plein écran</Text>
              </Pressable>
            </View>
            <Text style={styles.bulkHint}>Une ligne par élément. Exemples : Pain 3 150 · Riz 2K · Ciment 5x5000</Text>
            <TextInput
              value={bulkText}
              onChangeText={setBulkText}
              multiline
              autoFocus
              placeholder={'Pain 3 150\nTransport 15000\nCiment 5x5000'}
              placeholderTextColor={pointagePalette.subtle}
              style={styles.bulkInput}
            />
            {bulkParsedItems.length ? (
              <View style={styles.bulkPreview}>
                <Text style={styles.bulkPreviewTitle}>{bulkParsedItems.length} ligne(s) reconnue(s)</Text>
                {bulkParsedItems.slice(0, 4).map((item, index) => (
                  <View key={`${item.id}-${index}`} style={styles.bulkPreviewRow}>
                    <Text style={styles.bulkPreviewProduct} numberOfLines={1}>{item.product}</Text>
                    <Text style={styles.bulkPreviewAmount}>{formatCashierAmount(item.total, item.currency)}</Text>
                  </View>
                ))}
                {bulkParsedItems.length > 4 ? <Text style={styles.bulkHint}>+{bulkParsedItems.length - 4} autre(s)</Text> : null}
              </View>
            ) : null}
            <View style={styles.bulkActions}>
              <Pressable onPress={() => setBulkOpen(false)} style={styles.bulkCancel}><Text style={styles.bulkCancelText}>Annuler</Text></Pressable>
              <Pressable
                disabled={!bulkParsedItems.length}
                onPress={() => {
                  if (!bulkParsedItems.length) return;
                  onItemsChange(ensureUniqueCashierItemIds([...items, ...bulkParsedItems.map((item) => ({ ...item, createdAt: new Date().toISOString() }))]));
                  setBulkText("");
                  setBulkOpen(false);
                }}
                style={[styles.bulkAdd, !bulkParsedItems.length && styles.bulkAddDisabled]}
              >
                <Text style={styles.bulkAddText}>Ajouter {bulkParsedItems.length || ""}</Text>
              </Pressable>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  ambiguitySheet: { backgroundColor: pointagePalette.surface, borderTopLeftRadius: 18, borderTopRightRadius: 18, gap: 8, padding: 16, paddingBottom: 24 },
  ambiguityOption: { alignItems: "center", backgroundColor: pointagePalette.surfaceSoft, borderColor: pointagePalette.border, borderRadius: 10, borderWidth: 1, flexDirection: "row", gap: 8, padding: 11 },
  ambiguityLabel: { color: pointagePalette.text, fontSize: 12, fontWeight: "800" },
  enterHint: { color: pointagePalette.subtle, fontSize: 12, lineHeight: 16 },
  bulkButton: { alignItems: "center", alignSelf: "flex-start", flexDirection: "row", gap: 5, paddingVertical: 2 },
  bulkButtonText: { color: pointagePalette.successBright, fontSize: 12, fontWeight: "700" },
  bulkOverlay: { flex: 1, justifyContent: "flex-end" },
  bulkBackdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: "rgba(0,0,0,0.62)" },
  bulkSheet: { backgroundColor: pointagePalette.surface, borderTopLeftRadius: 20, borderTopRightRadius: 20, gap: 8, maxHeight: "82%", padding: 16, paddingBottom: 24 },
  bulkHandle: { alignSelf: "center", backgroundColor: pointagePalette.subtle, borderRadius: 99, height: 4, marginBottom: 4, width: 36 },
  bulkTitle: { color: pointagePalette.text, fontSize: 17, fontWeight: "800" },
  bulkHint: { color: pointagePalette.subtle, fontSize: 12 },
  bulkInput: { backgroundColor: pointagePalette.surfaceSoft, borderColor: pointagePalette.border, borderRadius: 10, borderWidth: 1, color: pointagePalette.text, fontSize: 20, minHeight: 110, padding: 9, textAlignVertical: "top", fontWeight: '700', },
  bulkExpand: { borderColor: pointagePalette.border, borderRadius: 10, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5 },
  bulkExpandText: { color: pointagePalette.text, fontSize: 12, fontWeight: "800" },
  fullRoot: { backgroundColor: pointagePalette.surface, flex: 1, gap: 10, padding: 14, paddingTop: 24 },
  fullBar: { alignItems: "center", flexDirection: "row", gap: 8 },
  fullCols: { flexDirection: "row", gap: 10, paddingBottom: 40 },
  fullCol: { flex: 1, gap: 6, minWidth: 0 },
  fullLabel: { color: pointagePalette.subtle, fontSize: 10, fontWeight: "800", letterSpacing: 0.6 },
  fullRow: { alignItems: "center", backgroundColor: pointagePalette.surfaceAlt, borderRadius: 9, flexDirection: "row", gap: 8, padding: 8 },
  fullRowBad: { borderColor: "#E39B2D", borderWidth: 1 },
  fullN: { color: pointagePalette.subtle, fontSize: 11, fontWeight: "800", width: 16 },
  bulkPreview: { backgroundColor: pointagePalette.surfaceAlt, borderRadius: 9, gap: 4, padding: 8 },
  bulkPreviewTitle: { color: pointagePalette.successBright, fontSize: 12, fontWeight: "800" },
  bulkPreviewRow: { flexDirection: "row", justifyContent: "space-between" },
  bulkPreviewProduct: { color: pointagePalette.text, flex: 1, fontSize: 12 },
  bulkPreviewAmount: { color: pointagePalette.text, fontSize: 12, fontWeight: "700" },
  bulkActions: { flexDirection: "row", gap: 8, marginTop: 3 },
  bulkCancel: { alignItems: "center", borderColor: pointagePalette.border, borderRadius: 10, borderWidth: 1, flex: 1, height: 44, justifyContent: "center" },
  bulkCancelText: { color: pointagePalette.text, fontSize: 12, fontWeight: "700" },
  bulkAdd: { alignItems: "center", backgroundColor: pointagePalette.successBright, borderRadius: 10, flex: 1, height: 44, justifyContent: "center" },
  bulkAddDisabled: { opacity: 0.4 },
  bulkAddText: { color: pointagePalette.darkIcon, fontSize: 12, fontWeight: "800" },
  wrapper: {
    gap: 8,
  },
  wrapperScrollable: {
    flex: 1,
    minHeight: 0,
  },
  label: {
    color: pointagePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  helperText: {
    color: pointagePalette.subtle,
    fontSize: 12,
    lineHeight: 18,
  },
  modalDateLabel: {
    color: pointagePalette.subtle,
    fontSize: 9.5,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  modalDateRow: {
    alignItems: "center",
    backgroundColor: activePalette.surfaceSecondary,
    borderRadius: 12,
    flexDirection: "row",
    gap: 8,
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  modalDateValue: {
    color: activePalette.text,
    fontSize: 13,
    fontWeight: "700",
  },
  mqField: { alignItems: "center", backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 13, borderWidth: 1.5, flexDirection: "row", gap: 8, minHeight: 52, paddingHorizontal: 12, paddingVertical: 10.5 },
  mqFieldOn: { backgroundColor: activePalette.surfaceSecondary, borderColor: activePalette.primary, elevation: 4, shadowColor: activePalette.primary, shadowOffset: { height: 8, width: 0 }, shadowOpacity: 0.3, shadowRadius: 10, transform: [{ translateY: -2 }] },
  mqInput: { backgroundColor: "transparent", borderWidth: 0, color: activePalette.text, flex: 1, fontSize: 16, fontWeight: "600", minHeight: 28, paddingHorizontal: 0, paddingVertical: 0 },
  mqPlus: { alignItems: "center", backgroundColor: activePalette.primary, borderRadius: 9, height: 28, justifyContent: "center", width: 28 },
  mqLines: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderRadius: 14, borderWidth: 1, overflow: "hidden" },
  mqLine: { alignItems: "center", borderTopColor: activePalette.border, borderTopWidth: 1, flexDirection: "row", gap: 10, minHeight: 59, paddingHorizontal: 12, paddingVertical: 10 },
  mqText: { flex: 1, maxWidth: "78%", minWidth: 0 },
  mqValue: { alignItems: "flex-end", minWidth: "20%" },
  mqLineSub: { backgroundColor: activePalette.surfaceSecondary, borderTopColor: "transparent", minHeight: 48, paddingLeft: 28, paddingVertical: 7 },
  mqCircle: { alignItems: "center", backgroundColor: activePalette.primaryContainer, borderColor: activePalette.primaryContainer, borderRadius: 13, borderWidth: 2, height: 26, justifyContent: "center", width: 26 },
  mqCircleText: { color: activePalette.primary, fontSize: 11, fontWeight: "800" },
  mqSubMark: { color: activePalette.textMuted, fontSize: 12, width: 14 },
  mqName: { color: activePalette.text, fontSize: 14.5, fontWeight: "800", lineHeight: 22 },
  mqSmall: { color: activePalette.textMuted, fontSize: 11, fontWeight: "600", lineHeight: 16.5 },
  mqAmount: { color: activePalette.text, fontSize: 14.5, fontVariant: ["tabular-nums"], fontWeight: "800" },
  mqSheet: { backgroundColor: activePalette.surface, borderColor: activePalette.border, borderTopLeftRadius: 22, borderTopRightRadius: 22, borderTopWidth: 1, gap: 9, paddingBottom: 15, paddingHorizontal: 13, paddingTop: 11 },
  mqGrab: { alignSelf: "center", backgroundColor: activePalette.border, borderRadius: 3, height: 5, width: 42 },
  mqSheetTitle: { color: activePalette.text, fontSize: 15, fontWeight: "800", margin: 0, padding: 0 },
  mqFlds: { flexDirection: "row", gap: 7 },
  mqFld: { backgroundColor: activePalette.surfaceSecondary, borderRadius: 10, flex: 1, paddingHorizontal: 9, paddingVertical: 7 },
  mqFldLabel: { color: activePalette.textMuted, fontSize: 10, fontWeight: "700" },
  mqFldInput: { borderWidth: 0, color: activePalette.text, fontSize: 15, fontVariant: ["tabular-nums"], fontWeight: "700", margin: 0, padding: 0 },
  mqBtns: { flexDirection: "row", gap: 8 },
  mqBtn: { alignItems: "center", borderColor: activePalette.border, borderRadius: 11, borderWidth: 1, flex: 1, padding: 10 },
  mqBtnText: { fontSize: 13, fontWeight: "800" },
  inputRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  input: {
    backgroundColor: pointagePalette.surfaceSoft,
    borderColor: pointagePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    color: pointagePalette.text,
    flex: 1,
    fontSize: 20,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 12, fontWeight: '700', },
  addButton: {
    alignItems: "center",
    backgroundColor: pointagePalette.success,
    borderRadius: 14,
    height: 44,
    justifyContent: "center",
    width: 44,
  },
  addButtonDisabled: {
    opacity: 0.45,
  },
  previewRow: {
    alignItems: "flex-start",
    backgroundColor: pointagePalette.surface,
    borderColor: pointagePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  previewTextBlock: {
    flex: 1,
    gap: 2,
    paddingRight: 10,
  },
  previewLabel: {
    color: pointagePalette.text,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 18,
  },
  previewSubLabel: {
    color: pointagePalette.subtle,
    fontSize: 12,
    lineHeight: 16,
  },
  previewAmount: {
    color: pointagePalette.successBright,
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 18,
    textAlign: "right",
  },
  lines: {
    backgroundColor: pointagePalette.surface,
    borderColor: pointagePalette.border,
    borderRadius: 16,
    borderWidth: 1,
    overflow: "hidden",
  },
  linesScrollView: {
    flex: 1,
    minHeight: 0,
  },
  linesScrollContent: {
    flexGrow: 1,
  },
  lineRow: {
    alignItems: "center",
    backgroundColor: pointagePalette.surface,
    borderBottomColor: pointagePalette.divider,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  lineStatusButton: {
    alignItems: "center",
    height: 22,
    justifyContent: "center",
    width: 22,
  },
  lineStatusPlaceholder: {
    alignItems: "center",
    height: 22,
    justifyContent: "center",
    width: 26,
  },
  lineStatusNumber: {
    color: pointagePalette.subtle,
    fontSize: 14,
    fontWeight: "900",
    lineHeight: 18,
  },
  lineContent: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 10,
    minWidth: 0,
  },
  lineBullet: {
    backgroundColor: pointagePalette.successBright,
    borderRadius: 999,
    height: 6,
    marginTop: 4,
    width: 6,
  },
  lineValidationIcon: {
    alignItems: "center",
    backgroundColor: "transparent",
    borderColor: pointagePalette.subtle,
    borderRadius: 999,
    borderWidth: 1,
    height: 18,
    justifyContent: "center",
    width: 18,
  },
  lineValidationIconDone: {
    backgroundColor: pointagePalette.success,
    borderColor: pointagePalette.success,
  },
  lineValidationIconPartial: {
    backgroundColor: pointagePalette.warning,
    borderColor: pointagePalette.warning,
  },
  lineTextBlock: {
    flex: 1,
    gap: 1,
    paddingRight: 8,
  },
  lineLabel: {
    color: pointagePalette.text,
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 18,
  },
  lineSubLabel: {
    color: pointagePalette.subtle,
    fontSize: 12,
    lineHeight: 15,
  },
  lineVariationLabel: {
    color: pointagePalette.subtle,
    fontSize: 12,
    lineHeight: 16,
  },
  lineAmountBlock: {
    alignItems: "flex-end",
    gap: 1,
  },
  lineOldAmount: {
    color: activePalette.success,
    fontSize: 16,
    fontWeight: "800",
    lineHeight: 16,
  },
  lineOldAmountStrikethrough: {
    color: activePalette.textMuted,
    textDecorationLine: "line-through",
  },
  subHint: {
    alignItems: "center",
    backgroundColor: activePalette.primaryContainer,
    borderRadius: 10,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  subHintText: {
    color: activePalette.primary,
    flex: 1,
    fontSize: 11.5,
    fontWeight: "700",
  },
  lineRowSub: {
    backgroundColor: activePalette.surfaceSecondary,
    paddingLeft: 6,
  },
  lineSubMark: {
    backgroundColor: activePalette.border,
    borderRadius: 1,
    height: 2,
    marginRight: 2,
    width: 12,
  },
  lineAmount: {
    color: pointagePalette.neutralAmount,
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 18,
    textAlign: "right",
  },
  lineAmountDone: {
    color: pointagePalette.successBright,
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 18,
    textAlign: "right",
  },
  lineAmountPartial: {
    color: pointagePalette.warning,
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 18,
    textAlign: "right",
  },
  lineTraceAmount: {
    color: activePalette.textMuted,
    fontSize: 12,
    fontWeight: "800",
    lineHeight: 16,
    textAlign: "right",
  },
  lineDeltaSummary: {
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
    textAlign: "right",
  },
  lineDeltaAmount: {
    fontSize: 12,
    fontWeight: "700",
    lineHeight: 16,
  },
  lineDeltaValue: {
    color: pointagePalette.trace,
    fontSize: 13,
    fontWeight: "800",
    lineHeight: 18,
    textAlign: "right",
  },
  lineDeltaPositive: {
    color: activePalette.success,
  },
  lineDeltaNegative: {
    color: activePalette.danger,
  },
  modalOverlay: {
    backgroundColor: "rgba(0, 0, 0, 0.5)",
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
    backgroundColor: pointagePalette.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    gap: spacing.md,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
  },
  modalTitle: {
    color: pointagePalette.text,
    fontSize: 18,
    fontWeight: "800",
  },
  modalHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  modalHeaderIconButton: {
    alignItems: "center",
    backgroundColor: pointagePalette.surfaceAlt,
    borderColor: pointagePalette.border,
    borderRadius: 999,
    borderWidth: 1,
    height: 30,
    justifyContent: "center",
    width: 30,
  },
  modalSummary: {
    backgroundColor: pointagePalette.surfaceAlt,
    borderColor: pointagePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: 4,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  modalSummaryLabel: {
    color: pointagePalette.text,
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 18,
  },
  modalSummaryMeta: {
    color: pointagePalette.successBright,
    fontSize: 13,
    fontWeight: "800",
  },
  modalAction: {
    alignItems: "center",
    backgroundColor: pointagePalette.surfaceAlt,
    borderColor: pointagePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  modalActionEmphasis: {
    backgroundColor: pointagePalette.successBright,
    borderColor: pointagePalette.successBright,
    justifyContent: "space-between",
  },
  modalActionText: {
    color: pointagePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  modalActionEmphasisText: {
    color: pointagePalette.darkIcon,
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    marginLeft: 2,
  },
  modalActionBadge: {
    backgroundColor: "rgba(4, 17, 10, 0.18)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  modalActionBadgeText: {
    color: pointagePalette.darkIcon,
    fontSize: 14,
    fontWeight: "800",
  },
  modalInput: {
    backgroundColor: pointagePalette.surfaceAlt,
    borderColor: pointagePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    color: pointagePalette.text,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 12, fontSize: 20, fontWeight: '700', },
  modalInputRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  modalCheckRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
    paddingHorizontal: 2,
  },
  modalCheckLabel: {
    color: pointagePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  modalInputThird: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 10, fontSize: 20, fontWeight: '700', minHeight: 60, },
  modalButtonRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  historyCard: {
    backgroundColor: pointagePalette.background,
    borderColor: pointagePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    gap: spacing.sm,
    padding: spacing.md,
  },
  historyTitle: {
    color: pointagePalette.text,
    fontSize: 13,
    fontWeight: "800",
  },
  historyRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: spacing.sm,
  },
  historyDot: {
    backgroundColor: pointagePalette.successBright,
    borderRadius: 999,
    height: 6,
    width: 6,
  },
  historyCopy: {
    flex: 1,
    minWidth: 0,
  },
  historyLabel: {
    color: pointagePalette.text,
    fontSize: 12,
    fontWeight: "700",
  },
  historyAmount: {
    color: pointagePalette.successBright,
    fontSize: 12,
    fontWeight: "800",
    textAlign: "right",
  },
  modalSecondaryButton: {
    alignItems: "center",
    backgroundColor: pointagePalette.surfaceAlt,
    borderColor: pointagePalette.border,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  modalSecondaryButtonText: {
    color: pointagePalette.text,
    fontSize: 14,
    fontWeight: "700",
  },
  modalPrimaryButton: {
    alignItems: "center",
    backgroundColor: pointagePalette.successBright,
    borderRadius: 14,
    flex: 1,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: spacing.md,
  },
  modalPrimaryButtonDisabled: {
    opacity: 0.45,
  },
  modalPrimaryButtonText: {
    color: pointagePalette.darkIcon,
    fontSize: 14,
    fontWeight: "800",
  },
});
