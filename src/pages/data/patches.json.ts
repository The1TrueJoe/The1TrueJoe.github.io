/**
 * The patch tracker's data, served as a file.
 *
 * `kernel-patches.astro` imports src/data/patches.json and Astro inlines it
 * into the page, so the JSON itself was never on the site: anything that
 * wanted the answer rather than the page had to read it out of the repository
 * on raw.githubusercontent.com, which is rate limited per IP and moves if the
 * output path ever does.
 *
 * openHC's send list wants sent, queued and accepted status without keeping it
 * by hand, and that is a fetch. This serves the same import the page renders,
 * so the page and the feed cannot disagree about where a patch stands.
 *
 * Static build, so this is written once to dist/data/patches.json and served
 * by Pages as an ordinary file. Response headers set here apply to `astro dev`
 * only; the extension is what gives it a JSON content type in production.
 */
import type { APIRoute } from "astro";
import patchFile from "@data/patches.json";

export const GET: APIRoute = () =>
  new Response(JSON.stringify(patchFile), {
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
