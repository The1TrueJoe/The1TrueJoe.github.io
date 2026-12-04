# Checkout Worker

The shop's only server. It exists because Stripe removed client-only Checkout:
creating a multi-item session needs a secret key, and a secret key cannot live
in a static site — least of all one whose source is public.

It is deliberately small. Deploy it once, put its URL in
`src/data/shop.json`, and it needs no further attention as products change.

## What it guarantees

The browser sends **SKUs and quantities. Never prices.** The Worker fetches
`https://telaak.dev/shop/catalog.json` — the site's own published catalog, built
from the Markdown in `src/content/products` — reads the amount for each SKU
there, and builds the Stripe line items itself with inline `price_data`.

So the worst a tampered browser can do is buy something that is actually for
sale, at the price it is actually listed at. Editing the page, the localStorage
cart, or the request body changes nothing about what is charged.

The catalog URL is fixed in `wrangler.toml`, not taken from the request, and is
fetched over TLS. Prices themselves are not secret — they are printed on the
page — so keeping them in the repository gives nothing away. It is *where the
amount is read* that matters, and it is read server-side, from the site's own
build.

On top of that:

- **Origin allowlist.** Requests without an `Origin` from `ALLOWED_ORIGINS` get
  no CORS headers and a 403, so no other site can drive checkouts with one of
  your visitors' sessions. Treat this as a browser control, **not
  authentication** — `Origin` is trivially forged by anything that is not a
  browser. It fails closed: an empty or unset `ALLOWED_ORIGINS` refuses
  everything rather than matching a request that sends no `Origin` at all.
- **Throttling.** 20 requests per IP per minute, best effort. Workers isolates
  are per-colo, so a distributed caller sees a higher effective limit; this
  raises the cost of casual abuse and nothing more. See the hardening note
  below for the control that actually holds.
- **Whole-order refusal.** A SKU that is unknown, retired or sold out fails the
  entire request rather than silently dropping a line.
- **Bounded orders.** At most 20 lines, quantity 1–10 each — a strict JSON
  number, not a coerced string — an 8 KB body cap, and any unit amount outside
  $0.01–$10,000 refused rather than charged: a malformed catalog should break
  checkout, not bill someone.
- **Unsteerable lookups.** SKUs are matched with `Object.hasOwn`, so a SKU of
  `__proto__` or `constructor` cannot return an object off the prototype chain.
- **Opaque errors.** Stripe's own message goes to the log, not the browser.

## Setup

Deployment is GitHub Actions'
([`.github/workflows/deploy-worker.yml`](../.github/workflows/deploy-worker.yml)),
and so are the secrets. Set three repository secrets once:

| Secret | What it is |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | A token with the **Edit Cloudflare Workers** template |
| `CLOUDFLARE_ACCOUNT_ID` | From the Workers page in the Cloudflare dashboard |
| `STRIPE_SECRET_KEY` | `sk_live_...` from the Stripe dashboard |

After that, pushing a change under `worker/` deploys it and pushes the Stripe key
to Cloudflare in the same step. The key is passed to the action **by name** rather
than by value, so it never appears in the workflow log; it exists only in GitHub's
secret store and in Cloudflare. There is nothing to run locally and nothing to put
on a laptop.

The workflow runs only when `worker/` changes — a note or a new product does not
need it redeployed, since the catalog is fetched at request time rather than baked
into the Worker. Run it by hand from the Actions tab if you ever need to.

Then take the deployed URL and put it in `src/data/shop.json` as
`checkoutEndpoint`. That URL is public and safe to commit; it is the secret key
that matters.

### Rotating the Stripe key

Update the `STRIPE_SECRET_KEY` repository secret and re-run the workflow from the
Actions tab. Nothing else changes, and nothing needs to be revoked in Cloudflare.

Everything else is plain config in `wrangler.toml` — success and cancel URLs,
which countries you ship to, and the `shr_...` shipping rate IDs Stripe should
offer. Tax is left to Stripe Tax (`automatic_tax`), which needs to be switched
on in the Stripe dashboard before it does anything.

## Worth doing, not yet done

Two hardening steps live outside this repository, in the Stripe and Cloudflare
dashboards. Neither is required for the shop to work, and both meaningfully
shrink what a compromise is worth:

1. **Use a restricted Stripe key.** `STRIPE_SECRET_KEY` is currently a full
   `sk_live`, which can read customers, issue refunds and move money. This
   Worker calls exactly one endpoint. Create a Restricted API Key with
   **Checkout Sessions: write** and nothing else, and put that in the GitHub
   secret instead. If the Worker or a CI run were ever compromised, the attacker
   would get the ability to create checkout pages — not to touch your balance.

2. **Add a Cloudflare rate-limiting rule** on the Worker's route, e.g. 30
   requests per minute per IP. It runs at the edge, before the Worker, and is
   not subject to the per-isolate weakness of the in-Worker throttle. Free plans
   include one rule, which is all this needs.

Neither changes any code here.

## Testing the security properties

```bash
cd worker && npm test
```

Hermetic — the catalog and Stripe are both stubbed, so it needs no credentials
and no network. It asserts the origin handling (including that a blank
`ALLOWED_ORIGINS` fails closed), every bound, the prototype-chain SKUs, the
throttle, that Stripe's own error text never reaches the browser, and — the one
that matters most — that a price forged into the request body is ignored in
favour of the catalog's. The deploy workflow runs it before it will deploy.

## Adding or repricing a product

Create it in the CMS, or as Markdown in `src/content/products`, and set the
price. That is the whole procedure — there is nothing to create in Stripe, and
nothing to paste back. The next site deploy republishes `catalog.json`, and the
Worker picks it up within five minutes (its cache TTL) without redeploying.

Repricing is the same: edit the number. Because the Worker prices each session
from the catalog rather than from a stored Stripe Price, there are no immutable
price objects to archive and no second list to keep in step.

Orders already completed are unaffected — a Checkout Session records the amount
it charged, so past receipts stay correct.

## Testing

Use a `sk_test_...` key and Stripe's `4242 4242 4242 4242` card. Add
`http://localhost:4321` to `ALLOWED_ORIGINS`, point `CATALOG_URL` at a deployed
site (the Worker cannot reach your laptop), and run `npx wrangler dev`.

Running locally is the one case where you need a key on your machine. Put it in
`worker/.dev.vars` (git-ignored, and never a live key):

```
STRIPE_SECRET_KEY=sk_test_...
```
