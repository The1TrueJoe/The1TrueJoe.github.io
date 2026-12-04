/**
 * Attack suite for the checkout Worker. Hermetic: the catalog and the Stripe
 * API are both stubbed, so this runs anywhere with no credentials and no
 * network, and asserts on the exact request the Worker would have sent.
 *
 *   node --test worker/test
 *
 * Every case here is a regression guard for something that was once wrong or
 * could plausibly go wrong. Add to it rather than trusting a careful read.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import worker from "../src/index.js";

const CATALOG = {
  currency: "USD",
  items: {
    "board:standard": { name: "Board", variant: "Standard", price: 149, soldOut: false },
    "board:addon": { name: "Board", variant: "Add-on", price: 40, soldOut: false },
    "board:gone": { name: "Board", variant: "Gone", price: 99, soldOut: true },
    "board:free": { name: "Board", variant: "Broken", price: 0, soldOut: false },
  },
};

const ENV = {
  STRIPE_SECRET_KEY: "sk_test_stub",
  CATALOG_URL: "https://example.test/shop/catalog.json",
  ALLOWED_ORIGINS: "https://telaak.dev",
  SUCCESS_URL: "https://telaak.dev/shop/thanks",
  CANCEL_URL: "https://telaak.dev/shop/cart",
  SHIPPING_COUNTRIES: "US",
  SHIPPING_RATE_IDS: "",
};

let sent = null;

globalThis.fetch = async (url, init) => {
  if (String(url).includes("api.stripe.com")) {
    sent = new URLSearchParams(init.body);
    return Response.json({ url: "https://checkout.stripe.com/c/pay/STUB" });
  }
  return Response.json(CATALOG);
};

let seed = 0;
const post = (body, { origin = "https://telaak.dev", method = "POST", ip, headers = {} } = {}) => {
  sent = null;
  return worker.fetch(
    new Request("https://checkout.test/", {
      method,
      headers: {
        "content-type": "application/json",
        "CF-Connecting-IP": ip ?? `10.0.${Math.floor(seed / 250)}.${++seed % 250}`,
        ...(origin ? { Origin: origin } : {}),
        ...headers,
      },
      ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
    }),
    ENV
  );
};

const ok = [{ sku: "board:standard", qty: 1 }];

test("refuses a cross-origin caller", async () => {
  assert.equal((await post({ items: ok }, { origin: "https://evil.example" })).status, 403);
});

test("refuses a request with no Origin", async () => {
  assert.equal((await post({ items: ok }, { origin: null })).status, 403);
});

test("fails closed when ALLOWED_ORIGINS is unset or empty", async () => {
  for (const broken of [undefined, "", "   ", ",,"]) {
    const response = await worker.fetch(
      new Request("https://checkout.test/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: ok }),
      }),
      { ...ENV, ALLOWED_ORIGINS: broken }
    );
    assert.equal(response.status, 403, `ALLOWED_ORIGINS=${JSON.stringify(broken)} must not open up`);
  }
});

test("refuses anything but POST", async () => {
  assert.equal((await post(null, { method: "GET" })).status, 405);
});

test("refuses an empty or oversized cart", async () => {
  assert.equal((await post({ items: [] })).status, 400);
  assert.equal((await post({ items: Array(21).fill(ok[0]) })).status, 400);
});

test("refuses an oversized body before parsing it", async () => {
  const response = await post({ items: ok }, { headers: { "content-length": "99999" } });
  assert.equal(response.status, 413);
});

test("refuses an unknown, sold-out, or unpriced SKU", async () => {
  for (const sku of ["board:nope", "board:gone", "board:free"]) {
    assert.equal((await post({ items: [{ sku, qty: 1 }] })).status, 409, sku);
  }
});

test("refuses a SKU that walks the prototype chain", async () => {
  for (const sku of ["__proto__", "constructor", "toString", "hasOwnProperty"]) {
    assert.equal((await post({ items: [{ sku, qty: 1 }] })).status, 409, sku);
  }
});

test("refuses an out-of-range quantity", async () => {
  /* Strings, booleans and fractions are refused, not coerced. */
  for (const qty of [0, -1, 11, 9999, 1.5, "2", true, NaN, null, undefined]) {
    const status = (await post({ items: [{ sku: "board:standard", qty }] })).status;
    assert.equal(status, 400, `qty=${qty} gave ${status}`);
  }
});

test("throttles one IP without affecting another", async () => {
  let last;
  for (let i = 0; i < 21; i++) last = await post({ items: ok }, { ip: "203.0.113.7" });
  assert.equal(last.status, 429);
  assert.equal((await post({ items: ok }, { ip: "203.0.113.8" })).status, 200);
});

test("ignores a price forged into the request body", async () => {
  const response = await post({
    items: [
      { sku: "board:standard", qty: 2, price: 1, unit_amount: 1, unitAmount: 1, amount: 1 },
      { sku: "board:addon", qty: 1 },
    ],
  });

  assert.equal(response.status, 200);

  const amounts = [...sent].filter(([k]) => k.includes("unit_amount")).map(([, v]) => Number(v));
  assert.deepEqual(amounts, [14900, 4000], "amounts must come from the catalog, not the request");
});

test("sends a well-formed session, priced from the catalog", async () => {
  await post({ items: [{ sku: "board:standard", qty: 2 }] });

  assert.equal(sent.get("mode"), "payment");
  assert.equal(sent.get("success_url"), ENV.SUCCESS_URL);
  assert.equal(sent.get("cancel_url"), ENV.CANCEL_URL);
  assert.equal(sent.get("shipping_address_collection[allowed_countries][0]"), "US");
  assert.equal(sent.get("line_items[0][quantity]"), "2");
  assert.equal(sent.get("line_items[0][price_data][unit_amount]"), "14900");
  /* Stripe requires a lowercase ISO code; the CMS field is written "USD". */
  assert.equal(sent.get("line_items[0][price_data][currency]"), "usd");
  assert.equal(sent.get("line_items[0][price_data][product_data][name]"), "Board — Standard");
  /* No price ID may ever be sent: the repository is the price list. */
  assert.equal(sent.get("line_items[0][price]"), null);
});

test("never leaks Stripe's own error text to the caller", async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) =>
    String(url).includes("api.stripe.com")
      ? Response.json({ error: { message: "No such price: price_secret_internal" } }, { status: 400 })
      : realFetch(url, init);

  const response = await post({ items: ok });
  const body = await response.text();

  assert.equal(response.status, 502);
  assert.ok(!body.includes("price_secret_internal"), "internal detail must not reach the browser");

  globalThis.fetch = realFetch;
});
