import { defineCollection, z } from "astro:content";
import { glob } from "astro/loaders";

/**
 * Both collections are plain Markdown in src/content, which is what Pages CMS
 * edits — see .pages.yml. Keep the schemas and the CMS field list in step.
 */

/**
 * A CMS field left blank is written out as `""`, not omitted. Treat that as
 * absent so an emptied field never renders as a broken image or a dead link.
 */
const optionalText = z
  .string()
  .optional()
  .transform((value) => (value?.trim() ? value.trim() : undefined));

const optionalUrl = optionalText.pipe(z.string().url().optional());

const work = defineCollection({
  loader: glob({ base: "./src/content/work", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string(),
    /** Position in the Selected Work run, and the number printed beside it. */
    order: z.number(),
    category: z.string(),
    status: z.enum(["shipped", "wip", "archived"]).default("shipped"),
    /** One or two sentences for the landing row. */
    summary: z.string(),
    /** The larger opening line on the writeup itself; falls back to summary. */
    lede: optionalText,
    tags: z.array(z.string()).default([]),
    image: optionalText,
    imageAlt: optionalText,
    imageCaption: optionalText,
    repo: optionalUrl,
    live: optionalUrl,
    draft: z.boolean().default(false),
  }),
});

const notes = defineCollection({
  loader: glob({ base: "./src/content/notes", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    summary: z.string(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

/**
 * The shop. Every product is a Markdown file the CMS edits, and this file is
 * the single source of truth for what is sold and what it costs — there is no
 * second catalog in Stripe to keep in step.
 *
 * That is safe because of where the number is read, not where it is stored. A
 * price here is published to /shop/catalog.json, and the checkout Worker
 * fetches that itself, server side, to build the Stripe session. The browser
 * only ever names a SKU, so nothing a customer can edit reaches the amount.
 * See worker/README.md.
 */
const variant = z.object({
  /** Shown on the configuration buttons — "4GB / 32GB", "Assembled". */
  label: z.string(),
  /** Dollars. This is the number the customer is charged. */
  price: z.number().positive(),
  soldOut: z.boolean().default(false),
});

const products = defineCollection({
  loader: glob({ base: "./src/content/products", pattern: "**/*.md" }),
  schema: z.object({
    title: z.string(),
    /** Short form for the grid cards, where the full name would wrap badly. */
    shortName: optionalText,
    /** Which run on /shop this sits in. */
    category: z.enum(["boards", "service", "shelf"]),
    /** Position within its category. */
    order: z.number(),
    /** Printed above the name — "openHC", "Mail-in", "Kit". */
    kicker: z.string(),
    /** One or two sentences for cards and the detail lede. */
    blurb: z.string(),
    /** Pulled into the three-up run at the top of /shop. */
    featured: z.boolean().default(false),
    stockLabel: z.string().default("In stock"),
    image: optionalText,
    imageAlt: optionalText,
    /** Two supporting shots under the main one on the detail page. */
    gallery: z.array(z.object({ image: z.string(), alt: optionalText })).default([]),
    variants: z.array(variant).min(1),
    /** An optional extra line item, sold alongside — pre-flashed HA, say.
        The CMS writes the object out with its fields blank rather than omitting
        it, so an add-on nobody filled in is treated as absent. */
    addon: z
      .object({
        label: optionalText,
        note: optionalText,
        price: z.coerce.number().default(0),
      })
      .optional()
      .transform((addon) =>
        addon?.label ? { ...addon, label: addon.label } : undefined
      ),
    /* Coerced: YAML reads a bare `4` as a number, and a spec value is always
       printed rather than calculated. */
    specs: z.array(z.object({ k: z.string(), v: z.coerce.string() })).default([]),
    /** Cells for the comparison table on /shop, boards only. A `k` that matches
       a column named in Shop settings fills that column; anything else is
       ignored, so a stale row never bends the table out of shape. */
    compare: z.array(z.object({ k: z.string(), v: z.coerce.string() })).default([]),
    /** Overrides the shop-wide disclaimer under the buy column. */
    disclaimer: optionalText,
    draft: z.boolean().default(false),
  }),
});

export const collections = { work, notes, products };
