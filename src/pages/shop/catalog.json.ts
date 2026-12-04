import type { APIRoute } from "astro";

import shop from "@data/shop.json";
import { buildCatalog, getProducts } from "@lib/shop";

/**
 * The published catalog. Two things read it, and it exists so they cannot
 * disagree: the cart page, which renders line items from it, and the checkout
 * Worker, which fetches it to check that a SKU the browser asked for is really
 * on sale before it hands the matching price ID to Stripe.
 */
export const GET: APIRoute = async () => {
  const items = buildCatalog(await getProducts());

  return new Response(JSON.stringify({ currency: shop.currency, items }, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "public, max-age=300",
    },
  });
};
