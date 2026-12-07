#!/usr/bin/env node
/**
 * Put the parts of Monaco the patch viewer needs into public/vs.
 *
 * The editor is not committed — it is a build artifact, copied out of
 * node_modules by `prebuild` and ignored by git. Self-hosted rather than
 * loaded from a CDN, because this site makes no third-party requests: the
 * fonts are self-hosted for the same reason.
 *
 * Only a subset is copied. The full `min/vs` is 13 MB, most of it the
 * TypeScript, HTML, CSS and JSON language services and their web workers, none
 * of which a diff uses. What is left is the editor itself, the loader, the base
 * runtime and the basic-language tokenizers.
 */
import { cp, mkdir, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(HERE, "../public/vs");

const require = createRequire(import.meta.url);

/** Resolved through node so it does not assume a flat node_modules layout. */
function monacoVs() {
  const entry = require.resolve("monaco-editor/package.json");
  return join(dirname(entry), "min", "vs");
}

const WANTED = ["loader.js", "editor", "base", "basic-languages"];

const size = async (path) => {
  const { size: bytes } = await stat(path).catch(() => ({ size: 0 }));
  return bytes;
};

async function main() {
  let vs;
  try {
    vs = monacoVs();
    await stat(vs);
  } catch {
    // The viewer falls back to its own renderer when /vs is absent, so a build
    // without the dependency should warn rather than fail.
    console.warn("copy-monaco: monaco-editor is not installed, skipping");
    return;
  }

  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });

  for (const name of WANTED) {
    await cp(join(vs, name), join(OUT, name), { recursive: true });
  }

  const bytes = await size(join(OUT, "editor", "editor.main.js"));
  console.log(`copy-monaco: wrote public/vs (editor.main.js ${(bytes / 1024 / 1024).toFixed(1)} MB)`);
}

await main();
