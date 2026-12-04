/**
 * The only server the shop has: it turns a list of SKUs into a Stripe Checkout
 * Session and hands back the URL to redirect to.
 *
 * The security of the whole shop rests on one property — the browser never
 * sends a price, and this never trusts one. It sends SKUs. The Worker fetches
 * the site's own published catalog over TLS from a URL fixed in its config,
 * reads the amount from there, and builds the Stripe line items itself. So the
 * most a tampered client can do is buy something that is genuinely for sale, at
 * the price it is genuinely listed at.
 *
 * The catalog is generated from the Markdown in src/content/products, which
 * makes the repository the single source of truth for the shop. There is no
 * second price list in Stripe to drift out of step with it.
 *
 * Secrets: STRIPE_SECRET_KEY, pushed to Cloudflare by the deploy workflow from
 * the GitHub repository secret. It is never sent to the browser and never
 * appears in this repository.
 */

/** A hard ceiling on a single order, so a scripted request cannot ask Stripe
    to build a session with thousands of lines. */
const MAX_LINES = 20;
const MAX_QTY = 10;
/** A catalog that somehow published a nonsense amount should fail the checkout
    rather than charge it. Nothing in the shop is anywhere near $10,000. */
const MAX_UNIT_AMOUNT = 1_000_000;
/** The catalog changes only when the site redeploys; a few minutes of staleness
    is fine and keeps a burst of checkouts from hammering the origin. */
const CATALOG_TTL_MS = 5 * 60 * 1000;

let cached = { at: 0, items: null, currency: "usd" };

/**
 * Best-effort per-IP throttle.
 *
 * Honest about what this is: Workers isolates are per-colo and short-lived, so
 * a determined caller spread across regions sees a higher effective limit than
 * the number below. It raises the cost of casual abuse and nothing more. The
 * real control is a Cloudflare rate-limiting rule on the route — see
 * README.md — which runs before the Worker and cannot be evaded this way.
 *
 * The blast radius if it is evaded is Checkout Sessions, which are not charges;
 * the cost is Stripe API noise, not money.
 */
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 20;
const hits = new Map();

function rateLimited(request) {
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const now = Date.now();

  /* Sweep first: the map is per-isolate and must not grow without bound. */
  for (const [key, seen] of hits) {
    if (now - seen.at > RATE_WINDOW_MS) hits.delete(key);
  }

  const seen = hits.get(ip);
  if (!seen || now - seen.at > RATE_WINDOW_MS) {
    hits.set(ip, { at: now, count: 1 });
    return false;
  }

  seen.count++;
  return seen.count > RATE_MAX;
}

async function loadCatalog(env) {
  if (cached.items && Date.now() - cached.at < CATALOG_TTL_MS) return cached;

  const response = await fetch(env.CATALOG_URL, { cf: { cacheTtl: 300 } });
  if (!response.ok) throw new Error("Catalog unavailable");

  const { items, currency } = await response.json();
  /* Stripe wants a lowercase ISO code; the CMS field is written "USD". */
  cached = { at: Date.now(), items: items ?? {}, currency: (currency ?? "usd").toLowerCase() };
  return cached;
}

/**
 * Only the site itself may call this from a browser. An unknown origin gets no
 * CORS headers and a 403.
 *
 * This is not authentication — `Origin` is trivially forged by anything that is
 * not a browser — it only stops a page on someone else's domain from driving
 * checkouts with a visitor's session. The controls that matter against a direct
 * caller are the catalog-derived pricing and the bounds below.
 *
 * Note the empty-string filtering: without it, an unset or empty
 * ALLOWED_ORIGINS parses to [""], which matches a request that sends no Origin
 * header at all — a misconfiguration would silently open the endpoint. Fail
 * closed instead.
 */
function corsHeaders(request, env) {
  const allowed = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const origin = request.headers.get("Origin") ?? "";
  if (!origin || allowed.length === 0 || !allowed.includes(origin)) return null;

  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

const json = (body, status, headers) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

/** Stripe's API takes form encoding, including for nested fields. */
function encode(params) {
  const body = new URLSearchParams();
  for (const [key, value] of params) body.append(key, String(value));
  return body;
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: cors ? 204 : 403, headers: cors ?? {} });
    }
    if (!cors) return json({ error: "Forbidden" }, 403, {});
    if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, cors);

    if (rateLimited(request)) {
      return json({ error: "Too many requests. Wait a minute and try again." }, 429, {
        ...cors,
        "Retry-After": "60",
      });
    }

    /* A cart is a few hundred bytes. Anything larger is not a cart, and there is
       no reason to parse it. */
    const declared = Number(request.headers.get("Content-Length") ?? 0);
    if (declared > 8192) return json({ error: "Bad request" }, 413, cors);

    let payload;
    try {
      payload = await request.json();
    } catch {
      return json({ error: "Bad request" }, 400, cors);
    }

    const requested = Array.isArray(payload?.items) ? payload.items : [];
    if (requested.length === 0 || requested.length > MAX_LINES) {
      return json({ error: "Nothing to check out" }, 400, cors);
    }

    let catalog;
    try {
      catalog = await loadCatalog(env);
    } catch {
      return json({ error: "Shop is briefly unavailable. Try again in a moment." }, 503, cors);
    }

    const currency = catalog.currency;
    const lines = [];

    for (const item of requested) {
      /* `hasOwn` rather than a bare index: `sku` is attacker-controlled, and
         "__proto__" or "constructor" would otherwise return a truthy object off
         the prototype chain. Those fail the amount check below anyway, but a
         lookup that cannot be steered at all is the cheaper guarantee. */
      const sku = typeof item?.sku === "string" ? item.sku : "";
      const entry = Object.hasOwn(catalog.items, sku) ? catalog.items[sku] : null;
      /* Strictly a JSON number: `Number()` would quietly turn "2", " 2 " and
         even `true` into a quantity. Bounded either way, but a request that
         does not say what it means is a request to refuse. */
      const qty = typeof item?.qty === "number" ? item.qty : NaN;

      /* A SKU that is unknown, retired or sold out is not for sale — refuse the
         whole order rather than quietly drop a line and charge for something
         other than what was asked for. */
      if (!entry || entry.soldOut) {
        return json({ error: "Something in your cart is no longer available." }, 409, cors);
      }
      if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
        return json({ error: "Invalid quantity." }, 400, cors);
      }

      /* The amount comes from the catalog this Worker fetched, never from the
         request. Rounded here because the catalog carries dollars. */
      const unitAmount = Math.round(Number(entry.price) * 100);
      if (!Number.isInteger(unitAmount) || unitAmount < 1 || unitAmount > MAX_UNIT_AMOUNT) {
        console.error("Refusing implausible amount", sku, entry.price);
        return json({ error: "Something in your cart is mispriced." }, 409, cors);
      }

      lines.push({
        unitAmount,
        quantity: qty,
        /* What the customer sees on the Stripe page and on the receipt. Bounded
           because Stripe rejects an overlong name, which would turn a bad
           catalog entry into a broken checkout for the whole order. */
        name: String(entry.variant ? `${entry.name} — ${entry.variant}` : entry.name).slice(0, 250),
      });
    }

    const params = [
      ["mode", "payment"],
      ["success_url", env.SUCCESS_URL],
      ["cancel_url", env.CANCEL_URL],
      ["automatic_tax[enabled]", "true"],
      ["billing_address_collection", "required"],
      ["phone_number_collection[enabled]", "true"],
    ];

    (env.SHIPPING_COUNTRIES ?? "US").split(",").forEach((country, index) => {
      params.push([`shipping_address_collection[allowed_countries][${index}]`, country.trim()]);
    });

    /* Shipping rates are Stripe objects too, so what a customer is charged for
       postage is no more forgeable than what they are charged for a board. */
    (env.SHIPPING_RATE_IDS ?? "")
      .split(",")
      .filter(Boolean)
      .forEach((rate, index) => {
        params.push([`shipping_options[${index}][shipping_rate]`, rate.trim()]);
      });

    /* Inline `price_data` rather than pre-created Price objects: the repository
       is the price list, so there is nothing to create in Stripe ahead of time
       and nothing to archive when a price changes. Editing the Markdown — or
       the CMS — is the whole of changing a price. */
    lines.forEach((line, index) => {
      params.push([`line_items[${index}][quantity]`, line.quantity]);
      params.push([`line_items[${index}][price_data][currency]`, currency]);
      params.push([`line_items[${index}][price_data][unit_amount]`, line.unitAmount]);
      params.push([`line_items[${index}][price_data][product_data][name]`, line.name]);
      params.push([`line_items[${index}][price_data][tax_behavior]`, "exclusive"]);
    });

    const stripe = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: encode(params),
    });

    const session = await stripe.json();
    if (!stripe.ok || !session.url) {
      /* Stripe's own message can name price IDs and account state, so it stays
         in the log rather than going back to the browser. */
      console.error("Stripe error", session?.error?.message ?? stripe.status);
      return json({ error: "Could not start checkout. Try again in a moment." }, 502, cors);
    }

    return json({ url: session.url }, 200, cors);
  },
};
