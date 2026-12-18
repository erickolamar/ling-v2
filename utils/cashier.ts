import { createId, formatClockTime, formatHumanDate } from "@/utils/date";
import type {
    CashierLineHistoryEntry,
    CashierLineItem,
    Execution,
} from "@/utils/types";

const numberWords: Record<string, number> = {
  un: 1,
  une: 1,
  deux: 2,
  trois: 3,
  quatre: 4,
  cinq: 5,
  six: 6,
  sept: 7,
  huit: 8,
  neuf: 9,
  dix: 10,
};

const preservedPluralWords = new Set(["mais", "riz", "jus"]);

export function formatCashierProductLabel(value: string) {
  const product = value.trim();
  if (!product) {
    return "Produit";
  }

  return `${product.charAt(0).toUpperCase()}${product.slice(1)}`;
}

export function parseCashierPurchase(input: string): CashierLineItem | null {
  const rawText = input.trim();
  if (!rawText) return null;

  const normalized = normalizeCashierText(rawText);

  const operationItem = parseOperationPurchase(normalized, rawText);
  if (operationItem) return operationItem;

  const numbers = Array.from(normalized.matchAll(/\d+(?:[.,]\d+)?/g));
  if (!numbers.length) return null;

  const priceMatch = numbers[numbers.length - 1];
  const priceValue = parseCashierNumber(priceMatch[0]);
  if (!Number.isFinite(priceValue) || priceValue <= 0) return null;

  const priceIndex = priceMatch.index ?? normalized.length;
  const priceEndIndex = priceIndex + priceMatch[0].length;

  const beforePrice = normalized.slice(0, priceIndex);
  const afterPrice = normalized.slice(priceEndIndex);

  const wordQuantity = findWordQuantity(beforePrice);

  const quantity =
    numbers.length > 1
      ? Math.max(1, parseCashierNumber(numbers[0][0]) || 1)
      : (wordQuantity ?? 1);

  const pricingMode = detectPricingMode(beforePrice, afterPrice, quantity);

  let unitPrice: number;
  let total: number;

  if (pricingMode === "total") {
    total = priceValue;
    unitPrice = quantity > 0 ? total / quantity : total;
  } else {
    unitPrice = priceValue;
    total = quantity * unitPrice;
  }

  const product = normalizeProductName(`${beforePrice} ${afterPrice}`, quantity);

  return {
    id: createId("cash"),
    product,
    quantity,
    unitPrice,
    total,
    currency: "FCFA",
    rawText,
  };
}

function parseOperationPurchase(
  normalized: string,
  rawText: string,
): CashierLineItem | null {
  const hasEqual = normalized.includes("=");

  const expressionPart = hasEqual
    ? normalized.split("=")[0].trim()
    : normalized.trim();

  const resultPart = hasEqual ? normalized.split("=").at(-1)?.trim() : "";

  const expectedTotal =
    resultPart && /\d/.test(resultPart)
      ? parseCashierNumber(resultPart.match(/\d+(?:[.,]\d+)?/)?.[0] || "")
      : null;

  const hasExplicitOperator = /[+\-*/]/.test(expressionPart);
  const hasTotalMarker =
    /\b(a|pour|total|tout|en tout|ca fait|cela fait)\b/.test(expressionPart);

  const values = getNumbers(expressionPart);
  if (!values.length) return null;

  let quantity = 1;
  let unitPrice = 0;
  let total = 0;

  const product = normalizeProductName(expressionPart, values[0]);

  // Exemples :
  // "2 biscuit 50" => total 100
  // "biscuit 2 50" => total 100
  // "2 biscuit a 50" => total 50
  // "2 biscuit pour 50" => total 50
  if (!hasExplicitOperator && values.length >= 2) {
    quantity = values[0];

    const priceOrTotal = values[1];

    if (expectedTotal && expectedTotal > 0) {
      total = expectedTotal;
      unitPrice = quantity > 0 ? total / quantity : total;
    } else if (hasTotalMarker) {
      total = priceOrTotal;
      unitPrice = quantity > 0 ? total / quantity : total;
    } else {
      unitPrice = priceOrTotal;
      total = quantity * unitPrice;
    }
  }

  // Exemple : "2 * 50" ou "2 fois 50"
  else if (expressionPart.includes("*")) {
    if (values.length < 2) return null;

    quantity = values[0];
    unitPrice = values[1];
    total =
      expectedTotal && expectedTotal > 0 ? expectedTotal : quantity * unitPrice;
  }

  // Exemple : "200 + 300"
  else if (expressionPart.includes("+")) {
    quantity = values.length;
    total =
      expectedTotal && expectedTotal > 0
        ? expectedTotal
        : values.reduce((sum, value) => sum + value, 0);

    unitPrice = quantity > 0 ? total / quantity : total;
  }

  // Exemple : "1000 - 200"
  else if (expressionPart.includes("-")) {
    total =
      expectedTotal && expectedTotal > 0
        ? expectedTotal
        : values.slice(1).reduce((sum, value) => sum - value, values[0]);

    quantity = 1;
    unitPrice = total;
  }

  // Exemple : "1000 / 2"
  else if (expressionPart.includes("/")) {
    if (values.length < 2) return null;

    total = values[0];
    quantity = values[1];

    unitPrice =
      expectedTotal && expectedTotal > 0
        ? expectedTotal
        : quantity > 0
          ? total / quantity
          : total;
  } else {
    return null;
  }

  if (
    !Number.isFinite(quantity) ||
    !Number.isFinite(unitPrice) ||
    !Number.isFinite(total) ||
    quantity <= 0 ||
    unitPrice < 0 ||
    total <= 0
  ) {
    return null;
  }

  return {
    id: createId("cash"),
    product: product || "Produit",
    quantity,
    unitPrice,
    total,
    currency: "FCFA",
    rawText,
  };
}

export function getCashierPurchaseAlternatives(input: string): CashierLineItem[] {
  const parsed = parseCashierPurchase(input);
  if (!parsed) return [];
  const raw = input.trim();
  const normalized = normalizeCashierText(raw);
  if (/[x*+\-=/]/.test(normalized)) return [parsed];
  const numbers = Array.from(normalized.matchAll(/\d+(?:[.,]\d+)?/g));
  if (numbers.length !== 2) return [parsed];
  const first = parseCashierNumber(numbers[0][0]);
  const second = parseCashierNumber(numbers[1][0]);
  if (!Number.isFinite(first) || !Number.isFinite(second)) return [parsed];
  if (first < 10 || first > 99 || second < 100) return [parsed];
  const directTotal = Number(`${first}${Math.round(second)}`);
  if (!Number.isFinite(directTotal) || directTotal <= 0 || directTotal === parsed.total) return [parsed];
  const direct: CashierLineItem = {
    ...parsed,
    quantity: 1,
    unitPrice: directTotal,
    total: directTotal,
    rawText: raw,
  };
  return [parsed, direct];
}

export function parseCashierPurchases(input: string): CashierLineItem[] {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => parseCashierPurchase(line))
    .filter((item): item is CashierLineItem => Boolean(item));
}

export function formatCashierLine(item: CashierLineItem) {
  return `${item.product} | ${formatCashierNumber(item.quantity)} | ${formatCashierAmount(item.unitPrice, item.currency)} | ${formatCashierAmount(item.total, item.currency)}`;
}

export function formatCashierLabel(item: CashierLineItem) {
  const productLabel = formatCashierProductLabel(item.product);
  const price = formatCashierNumber(item.unitPrice);
  const quantity = formatCashierNumber(item.quantity);

  if (item.quantity === 1) {
    return `${productLabel} ${price}`.trim();
  }

  return `${quantity} ${productLabel} ${price}`.trim();
}

export function formatCashierLabelWithoutPrice(item: CashierLineItem) {
  const productLabel = formatCashierProductLabel(item.product);

  if (item.quantity === 1) {
    return productLabel;
  }

  return `${formatCashierNumber(item.quantity)} ${productLabel}`;
}

export function getListCalculatedExecutionReportLines(execution: Execution) {
  const actionHistory = execution.actionHistory ?? [];
  if (actionHistory.length) {
    return actionHistory.map((action) => {
      const label = action.label.trim();
      if (Number.isFinite(action.valueSnapshot)) {
        return `${label} | ${formatCashierAmount(action.valueSnapshot ?? 0)}`;
      }
      return label;
    });
  }

  const cashierRows = execution.cashierItems ?? [];
  if (cashierRows.length) {
    return cashierRows.map(
      (item) =>
        `${formatCashierLabelWithoutPrice(item).trim() || item.product}${item.note ? ` (${item.note})` : ''} | ${formatCashierAmount(getCashierExecutionTotal(item))}`,
    );
  }

  const listValues = execution.listValues ?? [];
  return listValues.map(
    (value, index) => `Element ${index + 1} | ${formatCashierAmount(value)}`,
  );
}

export function getListCalculatedExecutionComment(execution: Execution) {
  const note = execution.note?.trim();
  if (!note) {
    return "";
  }

  const marker = "\n\nNote:";
  if (execution.actionHistory?.length && note.includes(marker)) {
    return note.slice(note.lastIndexOf(marker) + marker.length).trim();
  }

  return execution.actionHistory?.length ? "" : note;
}

export function buildListCalculatedExecutionShareText(execution: Execution) {
  const listTitle = execution.listTitle?.trim();
  const reportLines = getListCalculatedExecutionReportLines(execution);
  const note = getListCalculatedExecutionComment(execution);
  const lines = [
    `Liste calculee du ${formatHumanDate(execution.date)}`,
    `Heure: ${execution.createdAt ? formatClockTime(execution.createdAt) : "00:00:00"}`,
  ];

  if (listTitle) {
    lines.splice(1, 0, `Titre: ${listTitle}`);
  }

  if (execution.note?.trim()) {
    if (note) {
      lines.push(`Note: ${note}`);
    }
  }

  if (reportLines.length) {
    lines.push("");
    reportLines.forEach((line) => {
      lines.push(line);
    });
    lines.push(`Total: ${formatCashierAmount(execution.value)}`);
  }

  return lines.join("\n");
}

export function buildListCalculatedExecutionPrintHtml(execution: Execution) {
  const listTitle = execution.listTitle?.trim();
  const reportLines = getListCalculatedExecutionReportLines(execution);
  const note = getListCalculatedExecutionComment(execution);
  const headerMeta = [
    `Date: ${formatHumanDate(execution.date)}`,
    `Heure: ${
      execution.createdAt ? formatClockTime(execution.createdAt) : "00:00:00"
    }`,
  ];

  const rowMarkup = reportLines.length
    ? reportLines
        .map(
          (line) => {
            const [label, amount] = line.split(" | ");
            return `
            <tr>
              <td>${escapeCashierHtml(label)}</td>
              <td class="num">${escapeCashierHtml(amount ?? "")}</td>
            </tr>`;
          },
        )
        .join("")
    : "";

  const total = formatCashierAmount(execution.value);

  const tableHeader = reportLines.length
    ? `
      <thead>
        <tr>
          <th>Ligne</th>
          <th>Total</th>
        </tr>
      </thead>`
    : `
      <thead>
        <tr>
          <th>Ligne</th>
          <th>Valeur</th>
        </tr>
      </thead>`;

  return `<!DOCTYPE html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>${escapeCashierHtml(listTitle || "Liste calculee")}</title>
    <style>
      body {
        font-family: Arial, sans-serif;
        padding: 24px;
        color: #161b22;
      }
      h1 {
        margin: 0 0 8px;
        font-size: 22px;
      }
      p {
        margin: 0 0 6px;
        color: #485465;
        font-size: 13px;
      }
      .note {
        margin: 12px 0 18px;
        padding: 12px;
        background: #f3f6f9;
        border-radius: 10px;
        color: #1f2933;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        margin-top: 12px;
      }
      th,
      td {
        border-bottom: 1px solid #d8e0e8;
        padding: 10px 8px;
        text-align: left;
        font-size: 13px;
      }
      th {
        color: #5b6777;
        font-size: 11px;
        text-transform: uppercase;
      }
      .num {
        text-align: right;
      }
      .total {
        margin-top: 14px;
        text-align: right;
        font-size: 16px;
        font-weight: 700;
      }
    </style>
  </head>
  <body>
    <h1>${escapeCashierHtml(listTitle || "Liste calculee")}</h1>
    ${headerMeta.map((line) => `<p>${escapeCashierHtml(line)}</p>`).join("")}
    ${note ? `<div class="note">${escapeCashierHtml(note)}</div>` : ""}
    <table>
      ${tableHeader}
      <tbody>${rowMarkup}</tbody>
    </table>
    <div class="total">Total: ${escapeCashierHtml(total)}</div>
  </body>
</html>`;
}

export function formatCashierLineDateTime(dateValue?: string) {
  const source = dateValue ? new Date(dateValue) : new Date();

  return source.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function buildCashierLineHistoryEntry(
  item: CashierLineItem,
  timestamp: string,
  baselineQuantity?: number,
): CashierLineHistoryEntry {
  const productLabel =
    formatCashierLabelWithoutPrice(item).trim() ||
    formatCashierProductLabel(item.product);
  const quantityLabel =
    Number.isFinite(baselineQuantity) &&
    Number.isFinite(item.quantity) &&
    Math.abs(item.quantity - (baselineQuantity as number)) > 0.0001
      ? `${formatCashierNumber(item.quantity)}/${formatCashierNumber(
          baselineQuantity as number,
        )}`
      : formatCashierNumber(item.quantity);

  return {
    id: createId("cash-history"),
    timestamp,
    label: `${quantityLabel} ${productLabel}`.trim(),
    amount: item.total,
    currency: item.currency,
  };
}

export function ensureCashierItemTimestamps(
  items: CashierLineItem[] | undefined,
  fallbackDateValue?: string,
) {
  const fallback = fallbackDateValue ?? new Date().toISOString();
  return (items ?? []).map((item) => ({
    ...item,
    createdAt: item.createdAt ?? fallback,
  }));
}

export function ensureUniqueCashierItemIds(
  items: CashierLineItem[] | undefined,
) {
  const seenIds = new Set<string>();

  return (items ?? []).map((item) => {
    let nextId = item.id?.trim();

    if (!nextId || seenIds.has(nextId)) {
      do {
        nextId = createId("cash");
      } while (seenIds.has(nextId));
    }

    seenIds.add(nextId);

    return nextId === item.id ? item : { ...item, id: nextId };
  });
}

export function sumCashierItems(items: CashierLineItem[]) {
  return items.reduce((total, item) => total + item.total, 0);
}

export function getCashierExecutionTotal(item: CashierLineItem) {
  const historyEntries = item.executionHistory ?? [];
  if (!historyEntries.length) {
    return item.total;
  }

  return historyEntries.reduce((total, entry) => total + entry.amount, 0);
}

export function sumCashierExecutionTotals(items: CashierLineItem[]) {
  return items.reduce(
    (total, item) => total + getCashierExecutionTotal(item) * (item.groupeSign ?? 1),
    0,
  );
}

export function formatCashierAmount(value: number, currency = "") {
  const formatted = value.toLocaleString("fr-FR").replace(/\s/g, ".");

  return `${formatted}`.trim();
}

/** 2K, 18,5K, 3M : écriture abrégée d'un montant (au-dessus de mille). */
export function formatCompactAmount(value: number) {
  const abs = Math.abs(value);
  const trim = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  if (abs >= 1_000_000) return `${trim(value / 1_000_000)}M`;
  if (abs >= 1_000) return `${trim(value / 1_000)}K`;
  return trim(value);
}

/** Montant affiché selon le choix de la personne : complet (18.500) ou abrégé (18,5K). */
export function formatAmountStyle(value: number, style: "auto" | "full" | "compact" = "full", currency = "") {
  return style === "compact" ? formatCompactAmount(value) : formatCashierAmount(value, currency);
}

/** Le Total : par défaut (auto), abrégé en K / M quand il compte beaucoup de zéros (250K, 2,5M). */
export function formatTotalAmount(value: number, style: "auto" | "full" | "compact" = "auto") {
  if (style === "full") return formatCashierAmount(value);
  const abs = Math.abs(value);
  const manyZeros = abs >= 1_000_000 || (abs >= 100_000 && abs % 1_000 === 0);
  return style === "compact" || manyZeros ? formatCompactAmount(value) : formatCashierAmount(value);
}

function normalizeCashierText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[’']/g, " ")
    /* 2K = 2000, 1,5K = 1500, 2M = 2000000 (le suffixe colle au nombre). */
    .replace(/(\d+(?:[.,]\d+)?)([km])(?![a-z0-9])/gi, (_m, n: string, u: string) =>
      String(Math.round(Number(n.replace(",", ".")) * (u.toLowerCase() === "k" ? 1_000 : 1_000_000))))
    .replace(/\blhuile\b/g, "huile")
    .replace(/\bx\b/g, "*")
    .replace(/\bfois\b/g, "*")
    .replace(/\bmultiplie par\b/g, "*")
    .replace(/\bplus\b/g, "+")
    .replace(/\bet\b/g, "+")
    .replace(/\bmoins\b/g, "-")
    .replace(/\bdivise par\b/g, "/")
    .replace(/\bsur\b/g, "/")
    .replace(/[^\w.,+\-*/=\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function parseCashierNumber(value: string) {
  return Number(value.replace(",", "."));
}

function getNumbers(value: string) {
  return Array.from(value.matchAll(/\d+(?:[.,]\d+)?/g))
    .map((match) => parseCashierNumber(match[0]))
    .filter((number) => Number.isFinite(number));
}

function findWordQuantity(value: string) {
  const words = value.split(/\s+/);
  const match = words.find((word) => numberWords[word] !== undefined);
  return match ? numberWords[match] : null;
}

function detectPricingMode(
  beforePrice: string,
  afterPrice: string,
  quantity: number,
): "unit" | "total" {
  const beforeWords = beforePrice.trim().split(/\s+/);
  const lastWord = beforeWords[beforeWords.length - 1] ?? "";
  const context = `${beforePrice} ${afterPrice}`;

  const hasUnitKeyword =
    /\b(chacun|chacune|unite|l unite|piece|par piece|par unite)\b/.test(
      context,
    );

  const hasTotalKeyword =
    /\b(total|en tout|tout|ensemble|ca fait|cela fait|pour)\b/.test(context);

  if (hasUnitKeyword) return "unit";
  if (hasTotalKeyword) return "total";

  if (lastWord === "de" || lastWord === "du") {
    return "unit";
  }

  if (lastWord === "a" || lastWord === "pour") {
    return quantity > 1 ? "total" : "unit";
  }

  if (quantity > 1) {
    return "total";
  }

  return "unit";
}

function normalizeProductName(value: string, quantity: number) {
  let product = value
    .replace(/\d+(?:[.,]\d+)?/g, " ")
    .replace(
      /\b(j|je|jai|ai|a|acher|achete|acheter|achetee|achetes|achetees|pris|prend|prends|prendre|paye|payer)\b/g,
      " ",
    )
    .replace(/\b(un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\b/g, " ")
    .replace(
      /\b(a|au|aux|de|des|du|d|le|la|les|l|pour|avec|fcfa|cfa|franc|francs|total|tout|en|ca|cela|fait|chacun|chacune|unite|piece)\b/g,
      " ",
    )
    .replace(/[+\-*/=]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!product) {
    product = "produit";
  }

  const singular = product
    .split(/\s+/)
    .map((word) => {
      if (
        quantity !== 1 &&
        word.length > 3 &&
        word.endsWith("s") &&
        !preservedPluralWords.has(word)
      ) {
        return word.slice(0, -1);
      }

      return word;
    })
    .join(" ");

  return singular.charAt(0).toUpperCase() + singular.slice(1);
}

function formatCashierNumber(value: number) {
  const rounded = Math.round(value * 100) / 100;

  return Number.isInteger(rounded)
    ? `${rounded}`
    : rounded.toFixed(2).replace(/\.?0+$/, "");
}

function escapeCashierHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
