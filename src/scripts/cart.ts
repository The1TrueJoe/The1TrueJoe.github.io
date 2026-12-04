/**
 * The cart, such as it is: a list of SKUs and quantities in localStorage.
 *
 * Deliberately no prices, names or images — those are looked up from
 * /shop/catalog.json when the cart is rendered, so a cart left open for a week
 * shows today's catalog rather than a stale copy, and so nothing the browser
 * stores can influence what Stripe charges.
 */

const KEY = "telaak.cart.v1";
const EVENT = "cart:change";
/** Enough for a hobby run, and a cheap upper bound on a scripted order. */
export const MAX_QTY = 10;

export type Line = { sku: string; qty: number };

export type CatalogEntry = {
  sku: string;
  slug: string;
  name: string;
  variant: string;
  price: number;
  image?: string;
  kind: "good" | "service" | "addon";
  soldOut: boolean;
};

/** Anything malformed is dropped rather than thrown — a bad entry from an old
    version of the site should empty a line, not break the page. */
export function read(): Line[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((line): line is Line => typeof line?.sku === "string" && Number.isFinite(line?.qty))
      .map((line) => ({ sku: line.sku, qty: clamp(line.qty) }))
      .filter((line) => line.qty > 0);
  } catch {
    return [];
  }
}

const clamp = (qty: number) => Math.max(0, Math.min(MAX_QTY, Math.floor(qty)));

function write(lines: Line[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* Private browsing, or a full quota. The page still works for this visit. */
  }
  document.dispatchEvent(new CustomEvent(EVENT, { detail: lines }));
}

export function add(sku: string, qty = 1) {
  const lines = read();
  const existing = lines.find((line) => line.sku === sku);
  if (existing) existing.qty = clamp(existing.qty + qty);
  else lines.push({ sku, qty: clamp(qty) });
  write(lines.filter((line) => line.qty > 0));
}

export function setQty(sku: string, qty: number) {
  write(read().map((line) => (line.sku === sku ? { ...line, qty: clamp(qty) } : line))
    .filter((line) => line.qty > 0));
}

export const remove = (sku: string) => write(read().filter((line) => line.sku !== sku));

export const clear = () => write([]);

export const count = () => read().reduce((total, line) => total + line.qty, 0);

export function onChange(handler: () => void) {
  document.addEventListener(EVENT, handler);
  /* Another tab's change lands as a storage event, not our custom one. */
  window.addEventListener("storage", (event) => {
    if (event.key === KEY) handler();
  });
}

let catalogRequest: Promise<Record<string, CatalogEntry>> | null = null;

export function loadCatalog(): Promise<Record<string, CatalogEntry>> {
  catalogRequest ??= fetch("/shop/catalog.json")
    .then((response) => (response.ok ? response.json() : { items: {} }))
    .then((data) => data.items ?? {})
    .catch(() => ({}));
  return catalogRequest;
}

export const money = (amount: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);
