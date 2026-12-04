import { getCollection, type CollectionEntry } from "astro:content";

import shop from "@data/shop.json";

export type Product = CollectionEntry<"products">;

/**
 * A line item is addressed by SKU, never by price. The browser stores SKUs and
 * quantities and nothing else; the amount is read out of the published catalog
 * by the checkout Worker, server side. So the only thing a customer can choose
 * is *what* to buy — never what it costs.
 */
export type Sku = {
  sku: string;
  slug: string;
  /** Product name as it reads in the cart. */
  name: string;
  /** The variant or add-on label under it. */
  variant: string;
  /** Dollars. The Worker converts to cents when it builds the session. */
  price: number;
  image?: string;
  kind: "good" | "service" | "addon";
  soldOut: boolean;
};

const slugify = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "default";

export const skuOf = (slug: string, label: string) => `${slug}:${slugify(label)}`;

/** `$149` rather than `$149.00`, and cents only when a price actually has them. */
export const money = (amount: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: shop.currency,
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
  }).format(amount);

export const displayName = (product: Product) => product.data.shortName ?? product.data.title;

/** Cheapest variant, which is what a card prints as "from". */
export const fromPrice = (product: Product) =>
  Math.min(...product.data.variants.map((variant) => variant.price));

export const priceLabel = (product: Product) =>
  product.data.variants.length > 1
    ? `From ${money(fromPrice(product))}`
    : money(product.data.variants[0].price);

export async function getProducts() {
  return (await getCollection("products", ({ data }) => !data.draft)).sort(
    (a, b) => a.data.order - b.data.order
  );
}

/**
 * Every purchasable line across every product, flattened. This is what the cart
 * page renders from and what the Worker prices from, so the page and the charge
 * cannot disagree about what exists or what it costs.
 */
export function buildCatalog(products: Product[]): Record<string, Sku> {
  const catalog: Record<string, Sku> = {};

  for (const product of products) {
    const { data } = product;
    const kind = data.category === "service" ? "service" : "good";

    for (const variant of data.variants) {
      const sku = skuOf(product.id, variant.label);
      catalog[sku] = {
        sku,
        slug: product.id,
        name: data.title,
        variant: variant.label,
        price: variant.price,
        image: data.image,
        kind,
        soldOut: variant.soldOut,
      };
    }

    if (data.addon) {
      const sku = skuOf(product.id, "addon");
      catalog[sku] = {
        sku,
        slug: product.id,
        name: data.title,
        variant: data.addon.label,
        price: data.addon.price,
        image: data.image,
        kind: "addon",
        soldOut: false,
      };
    }
  }

  return catalog;
}
