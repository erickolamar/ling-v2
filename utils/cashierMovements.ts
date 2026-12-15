import { formatCashierAmount, formatCashierLabelWithoutPrice, getCashierExecutionTotal } from './cashier';
import { createId } from './date';
import type { CashierLineItem,ExecutionAction } from './types';

const formatCashierNumber=(value:number)=>value.toLocaleString('fr-FR',{maximumFractionDigits:2});

export function buildCashierDraftDelta(
  initialItems: CashierLineItem[],
  nextItems: CashierLineItem[],
) {
  const initialById = new Map(
    initialItems.map((item) => [item.id, item] as const),
  );
  const actions: Array<{
    id: string;
    kind: "added" | "modified" | "removed";
    before?: CashierLineItem;
    after?: CashierLineItem;
  }> = [];

  nextItems.forEach((item) => {
    const previous = initialById.get(item.id);
    if (!previous) {
      actions.push({ id: item.id, kind: "added", after: item });
      return;
    }

    if (!areCashierItemsEqual(previous, item)) {
      actions.push({
        id: item.id,
        kind: "modified",
        before: previous,
        after: item,
      });
    }

    initialById.delete(item.id);
  });

  initialById.forEach((item) => {
    actions.push({ id: item.id, kind: "removed", before: item });
  });

  const currentTotal = actions.reduce(
    (sum, item) =>
      sum + (item.after ? getCashierExecutionTotal(item.after) : 0),
    0,
  );
  const baselineTotal = actions.reduce(
    (sum, item) =>
      sum + (item.before ? getCashierExecutionTotal(item.before) : 0),
    0,
  );

  return { actions, currentTotal, baselineTotal };
}

export function buildCashierActionHistory(
  actions: Array<{
    id: string;
    kind: "added" | "modified" | "removed";
    before?: CashierLineItem;
    after?: CashierLineItem;
  }>,
): ExecutionAction[] {
  return actions.map((action) => ({
    id: createId("action"),
    type: "save",
    timestamp: new Date().toISOString(),
    label: buildCashierHistoryLineLabel(action),
    valueSnapshot: action.after?.total ?? action.before?.total ?? 0,
  }));
}

export function buildCashierReportLines(
  actions: Array<{
    id: string;
    kind: "added" | "modified" | "removed";
    before?: CashierLineItem;
    after?: CashierLineItem;
  }>,
) {
  return actions.map((action) => formatCashierHistoryLine(action));
}

export function buildExecutionNoteWithReportLines(
  note: string,
  reportLines: string[],
) {
  const trimmedNote = note.trim();
  if (!reportLines.length) {
    return trimmedNote;
  }

  const reportText = reportLines.join("\n");
  if (!trimmedNote) {
    return reportText;
  }

  return `${reportText}\n\nNote: ${trimmedNote}`;
}

function buildCashierHistoryLineLabel(action: {
  kind: "added" | "modified" | "removed";
  before?: CashierLineItem;
  after?: CashierLineItem;
}) {
  const source = action.after ?? action.before;
  if (!source) return "Aucune action";

  const label = formatCashierLabelWithoutPrice(source).trim() || source.product;
  if (action.kind === "removed") {
    return `-${label}`;
  }

  if (action.kind === "modified") {
    const quantityLabel = formatCashierNumber(source.quantity);
    return `${quantityLabel} ${label}`;
  }

  const quantityLabel = formatCashierNumber(source.quantity);
  return `${quantityLabel} ${label}`;
}

function formatCashierHistoryLine(action: {
  kind: "added" | "modified" | "removed";
  before?: CashierLineItem;
  after?: CashierLineItem;
}) {
  const source = action.after ?? action.before;
  if (!source) return "Aucune action";

  const label = formatCashierLabelWithoutPrice(source).trim() || source.product;
  const quantityLabel = formatCashierNumber(source.quantity);

  if (action.kind === "removed") {
    return `-${quantityLabel} ${label} ${formatCashierAmount(source.total)}`;
  }

  if (action.kind === "modified") {
    return `${quantityLabel} ${label} ${formatCashierAmount(source.total)}`;
  }

  return `${quantityLabel} ${label} ${formatCashierAmount(source.total)}`;
}

export function areCashierItemsEqual(left: CashierLineItem, right: CashierLineItem) {
  return (
    left.product === right.product &&
    left.quantity === right.quantity &&
    left.unitPrice === right.unitPrice &&
    left.total === right.total &&
    left.currency === right.currency &&
    left.priceValidated === right.priceValidated
  );
}
