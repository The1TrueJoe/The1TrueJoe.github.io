# telaak.dev

My personal site. Astro, no framework runtime, static output to GitHub Pages.

Three things about it are worth knowing before you change anything:

1. **The Résumé section is generated, not written.** It comes from `resume.tex` in
   [The1TrueJoe/The1TrueJoe](https://github.com/The1TrueJoe/The1TrueJoe). Editing it
   here does nothing; edit the résumé.
2. **The Kernel page is generated too.** `src/data/patches.json` is written by a
   scheduled workflow, not by hand. See [Kernel patches](#kernel-patches).
3. **The look is a design system, not ad-hoc CSS.** `src/styles/modernist.css` holds the
   tokens and component classes. Take colors, type, spacing, radius and shadow from its
   variables — never a raw hex or px value the tokens already carry.

## Commands

| Command | What it does |
| --- | --- |
| `npm install` | Install dependencies |
| `npm run dev` | Dev server on http://localhost:4321 |
| `npm run sync:resume` | Re-pull the résumé into `src/data/resume.json` |
| `npm run copy:monaco` | Copy Monaco into `public/vs` for the patch viewer |
| `npm run build` | Sync the résumé, then build to `./dist` |
| `npm run preview` | Serve the built site locally |
| `npm run check` | Type-check the Astro and TypeScript sources |

`npm run build` runs `sync:resume` and `copy:monaco` first via `prebuild`. If GitHub is unreachable it
keeps the committed `src/data/resume.json`, so a build never fails on the network.

## Kernel patches

`/kernel` lists every patch I have sent upstream and where each one currently stands.
None of it is maintained by hand.

[`.github/workflows/sync-patches.yml`](.github/workflows/sync-patches.yml) runs
[kernel-patch-tracker](https://github.com/The1TrueJoe/kernel-patch-tracker) every
morning. That action scans mainline, linux-next and the subsystem trees I actually send
to, searches lore.kernel.org for anything posted but not yet applied, and writes
`src/data/patches.json`:

```
lore.kernel.org ─┐
mainline ────────┤
linux-next ──────┼─→ kernel-patch-tracker ─→ src/data/patches.json ─→ /kernel
net-next, iio, …─┘
```

A patch moves through four states on its own: `posted`, `queued` in a maintainer's
tree, `mainline`, and `released` once a non-rc tag contains it. The page re-reads the
file on every build, so a patch tagged in `v7.5` starts saying so the morning after the
tag, with nothing to edit here.

The page groups patches into the series they were sent as, taken from the b4 message-id,
so a reroll keeps its history rather than appearing as new work. The action also fetches
each patch itself into `public/patches`, because lore sends no `Access-Control-Allow-Origin`
and the page could not otherwise show one.

Opening a patch loads **Monaco**, self-hosted and lazily: `scripts/copy-monaco.mjs` runs in
`prebuild` and copies the parts that matter out of `node_modules` into `public/vs`, which is
gitignored because it is a build artifact. Only the editor, loader, base runtime and basic
languages are copied, around 5 MB of the package's 13; the TypeScript, HTML, CSS and JSON
language services are left behind. Nobody downloads any of it unless they open a diff.

Monaco ships 91 languages and `diff` is not one of them, so the page registers a small
Monarch grammar for it and themes the tokens from the site's own colour variables. It is the
plain editor rather than Monaco's diff editor: the diff editor compares two texts, and a
patch is not two texts, it is the difference itself. If Monaco fails to load the page falls
back to a small unified-diff formatter, so the patch is still readable.

The Selected Work row for this comes from `src/content/work/kernel-patches.md`, whose
summary carries `{{total}}`, `{{series}}` and `{{queued}}` tokens filled at build time
from the same file, so the row's numbers never drift from the page's.

The action only commits when something actually moved: the change check ignores the
timestamp, so a quiet day produces no commit and no rebuild. The bare clones are cached
between runs — without that cache the job re-clones mainline every morning.

To track a different address or another tree, edit the `authors` and `trees` inputs in
that workflow. Everything else follows.

## Writing and editing

Content is Markdown under `src/content`, edited either in an editor or through
**[Pages CMS](https://app.pagescms.org)** — sign in with GitHub, pick this repository,
and the fields defined in [`.pages.yml`](.pages.yml) appear as a form. Saving commits to
`main`, which triggers the deploy workflow. There is no CMS code in the site bundle and
no service to run.

What is editable there:

- **Project writeups** (`src/content/work`) — the Selected Work run and the pages behind
  it. `order` sets the position and the number printed beside the row.
- **Notes** (`src/content/notes`) — the writing section at `/notes`.
- **Site details** (`src/data/site.json`) — name, hero copy, the red "Now" panel, and the
  contact block.

If you add a field in `.pages.yml`, add it to the matching schema in
`src/content.config.ts` too. The schemas are what the build validates against, and a
field the CMS writes but the schema does not know about will fail the build.

### How work rows lay out

An entry with an `image` takes a full-width row, alternating which side the photograph
sits on. Entries without one pair up two-across, so the grid never shows a hole. Nothing
needs configuring — it follows from whether a writeup has a photograph.

There are no photographs in the repository right now; the ones the design mocked up were
placeholders and were removed. Upload real ones through the CMS media library (they land
in `public/assets/images`) and set them on a writeup to get the full-width treatment
back. The same applies to the social share image, which is empty in Site details — until
one is set, link previews correctly fall back to a text-only card rather than pointing at
a missing file.

## Notes

`/notes` pages at twenty per note — page one at `/notes`, the rest at `/notes/page/2`
onwards, so there is never a second URL serving the same first page. Every tag in use gets
an archive at `/notes/tags/<tag>`, built from the tags themselves rather than a list kept
anywhere, and each note links to the one before and after it in date order.

There is no feed. Each note carries `BlogPosting` structured data and the section carries
`Blog`, which is what search engines read.

## Résumé sync

The site does not parse LaTeX. `resume.tex` in
[The1TrueJoe/The1TrueJoe](https://github.com/The1TrueJoe/The1TrueJoe) is tagged with
`%%:` directives that say which of its macros carry which fields, and that repository's
Pages workflow runs [resume-tex-action](https://github.com/The1TrueJoe/resume-tex-action)
to publish `resume.json` next to the compiled PDF:

```
resume.tex ──┬─ latex ──────────────→ telaak.dev/The1TrueJoe/resume.pdf
             └─ resume-tex-action ──→ telaak.dev/The1TrueJoe/resume.json
                                              │
                                              └─→ sync-resume → src/data/resume.json
```

`scripts/sync-resume.mjs` fetches that JSON and writes `src/data/resume.json`. Extraction
happens once, at the source, so the page and the PDF are typeset from the same file and
cannot disagree. The fetch is cache-busted with a query string — the résumé deploy
finishes moments before this build starts, and Pages' CDN would otherwise serve the
previous copy.

Adding an entry to the résumé means tagging it there, not editing anything here. The
directive language is documented in
[resume-tex-action](https://github.com/The1TrueJoe/resume-tex-action#tagging-a-résumé);
the short version is that `%%: section`, `%%: entry`, `%%: item` and `%%: tags` comments
declare the mapping, and LaTeX ignores all of them.

To try a change against a local file before pushing it:

```bash
npm run sync:resume -- ../The1TrueJoe/resume.json
```

### Picking up a résumé change

When the résumé repository finishes publishing a new `resume.json`, it force-pushes an
annotated tag called `resume-latest` here over SSH, and the `tags: [resume-latest]`
trigger on the deploy workflow rebuilds the site. A résumé edit is live within a minute
or so.

Three details make that work, each of which is a trap if you change it:

- It is a **tag**, not a commit, so nothing lands in this repository's history.
- It must be **annotated**. A lightweight tag re-pushed to the commit it already points
  at is a no-op — git reports nothing to do and no push event fires. An annotated tag
  builds a fresh tag object each time, so the ref really changes.
- It is pushed with a **deploy key**, not `GITHUB_TOKEN`. Pushes made with `GITHUB_TOKEN`
  deliberately do not trigger workflows; pushes made with a deploy key do. A deploy key
  also cannot call the REST API, which is why this is a push rather than a
  `repository_dispatch`.

The key's public half is a write-enabled deploy key on this repository; its private half
is the `SITE_DEPLOY_KEY` secret in the résumé repository. Deploy keys do not expire, so
there is nothing to rotate. If it is ever removed, the résumé repository says so and
stops, and the site can be rebuilt by hand from the Actions tab.

## Layout

```
public/assets/
  fonts/Archivo/     self-hosted variable font — no third-party requests
  images/            photographs and screenshots; the CMS media library points here
  brand/             the Parkeze and Pulzr marks shown in the hero
scripts/
  sync-resume.mjs        fetch the published résumé -> src/data/resume.json
  rehype-prose-sections.mjs  group each `##` with its prose for the writeup layout
src/
  components/        header, footer, meta, tags, work row, note list, pager
  lib/
    notes.ts         sorting, paging and the tag index
    patches.ts       the shape of patches.json, and how /kernel groups it
    jsonld.ts        safe JSON-LD serialisation
  content/
    work/            project writeups (Markdown)
    notes/           notes (Markdown)
  content.config.ts  collection schemas — keep in step with .pages.yml
  data/
    site.json        editable site details
    resume.json      generated from the résumé; do not edit by hand
    patches.json     generated by the patch tracker; do not edit by hand
  layouts/Base.astro
  pages/
    index.astro      hero, selected work, Now, résumé, contact
    work/[...slug]   one page per writeup
    notes/           index, /page/n, /tags/x, and one page per note
    kernel.astro     upstream kernel patches, from src/data/patches.json
    404.astro
  styles/
    modernist.css    design tokens and components — the system
    site.css         page composition built from those tokens
.pages.yml           Pages CMS configuration
```

## The design system

Modernist: flat, architectural, set entirely in Archivo. A near-mono red (`#ec3013`) on a
light ground, a visible modular grid, zero corner radius, and strong 2px rules. Nothing
floats and nothing is decorated — alignment and the strength of the dividers do all the
organising.

- Everything is flush left, including labels inside wide buttons.
- The accent is for the primary action and small emphasis. The one place red runs as a
  field is the "Now" panel.
- Photographs print black and white, through the `.grayscale` wrapper.
- Do not round a corner, soften a rule into a hairline, or center hero copy.

## Deploying

Pushing to `main` builds and publishes to GitHub Pages
([`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)). The same workflow runs
when the résumé repository pushes `resume-latest`, and on demand.

The kernel patch list is on its own clock — see [Kernel patches](#kernel-patches). It
commits only when something moved, so it rebuilds the site only when there is something
new to show.
