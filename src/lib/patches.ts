/**
 * The shape kernel-patch-tracker writes into src/data/patches.json, and the
 * grouping the page renders.
 *
 * The file is written by a scheduled workflow, not by hand, so everything here
 * reads it defensively: a run that failed partway leaves a file with fewer
 * trees in it, and the page should still render what it does have.
 */

export type PatchStatus = "released" | "mainline" | "queued" | "posted";

export interface Series {
  id: string;
  version: number | null;
  index: number | null;
}

export interface Patch {
  subject: string;
  subsystem: string | null;
  series?: Series;
  patch?: string;
  /** Set when the sender did not write it: the patch's own From: line. */
  carried?: { name: string | null; email: string };
  /** Set when it touches a path MAINTAINERS puts under him. */
  maintained?: boolean;
  /** The MAINTAINERS sections it falls under, as they are titled there. */
  maintains?: string[];
  /** The project it was worked on under: the slug of that project's page. */
  project?: string;
  author: { name: string | null; email: string };
  authorDate: string | null;
  status: PatchStatus;
  release: string | null;
  rc: string | null;
  predictedRelease: string | null;
  trees: { name: string; sha: string; commitDate: string }[];
  lore: string | null;
}

export interface PatchFile {
  generatedAt?: string | null;
  authors?: string[];
  trees?: { name: string; ok?: boolean; describe?: string | null }[];
  summary?: Partial<Record<PatchStatus | "total", number>>;
  warnings?: string[];
  patches?: Patch[];
}

/** Order the page reads in: furthest along first. */
export const STATUS_ORDER: PatchStatus[] = ["released", "mainline", "queued", "posted"];

export const STATUS_LABEL: Record<PatchStatus, string> = {
  released: "In a released kernel",
  mainline: "Merged into mainline",
  queued: "Queued in a maintainer tree",
  posted: "Posted, awaiting review",
};

export const STATUS_NOTE: Record<PatchStatus, string> = {
  released: "Shipped, in a tagged kernel release.",
  mainline: "Applied to Linus's tree, waiting for the release to be tagged.",
  queued: "Applied by a maintainer, waiting for the merge window.",
  posted: "Sent to the list. Not applied anywhere yet.",
};

/** The version a row is labelled with — released, else where it is headed. */
export function versionOf(patch: Patch): string | null {
  if (patch.release) return patch.release;
  if (patch.predictedRelease) return `${patch.predictedRelease}?`;
  return null;
}

/** The tree worth naming: the one that says the most about where it sits. */
export function treeOf(patch: Patch): string | null {
  if (!patch.trees?.length) return null;
  const named = patch.trees.find((t) => t.name !== "mainline" && t.name !== "linux-next");
  return (named ?? patch.trees[0]).name;
}

export interface PatchGroup {
  status: PatchStatus;
  label: string;
  note: string;
  patches: Patch[];
}

/**
 * Group by status, and within a status by date, newest first.
 *
 * Empty groups are dropped rather than rendered as a heading over nothing —
 * "Posted, awaiting review" with no rows under it reads as a bug.
 */
export function groupPatches(file: PatchFile): PatchGroup[] {
  const patches = Array.isArray(file?.patches) ? file.patches : [];

  return STATUS_ORDER.map((status) => ({
    status,
    label: STATUS_LABEL[status],
    note: STATUS_NOTE[status],
    patches: patches
      .filter((patch) => patch?.status === status)
      .sort((a, b) => String(b.authorDate ?? "").localeCompare(String(a.authorDate ?? ""))),
  })).filter((group) => group.patches.length > 0);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * Short, absolute, and unambiguous. A kernel patch has no "last Tuesday".
 *
 * The date is taken straight off the front of the ISO string rather than put
 * through a Date, because `2026-12-03T19:30:00-05:00` is the 4th in UTC: the
 * same data rendered a day later when the site was built on a runner than when
 * it was built here. The leading YYYY-MM-DD is the author's own date, which is
 * what the commit records and what the page should show wherever it is built.
 */
export function formatDate(value: string | null | undefined): string | null {
  const match = String(value ?? "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [, year, month, day] = match;
  const name = MONTHS[Number(month) - 1];
  if (!name) return null;
  return `${name} ${Number(day)}, ${year}`;
}


/**
 * Fill `{{queued}}` and friends in a string from the current counts.
 *
 * The Selected Work row for the kernel work has to say how much of it there is,
 * and that number changes every time a maintainer picks something up. Writing
 * it into the Markdown would mean the row is wrong within a week, so the
 * Markdown holds the token and the number arrives from the same file the page
 * is built from.
 */
export function fillCounts(text: string, file: PatchFile): string {
  const summary = file?.summary ?? {};
  const series = new Set((file?.patches ?? []).map((patch) => patch?.series?.id).filter(Boolean));

  return String(text ?? "").replace(/\{\{(\w+)\}\}/g, (whole, key: string) => {
    if (key === "series") return String(series.size);
    const value = summary[key as keyof typeof summary];
    return value === undefined ? whole : String(value);
  });
}

export interface SeriesGroup {
  id: string;
  /** The furthest any patch in it has reached: the section it belongs under. */
  reached: PatchStatus;
  /** The slug read as words, or the subsystem when there was no b4 id. */
  label: string;
  patches: Patch[];
  version: number | null;
  /** The one status they all share, or null when the series is mid-flight. */
  status: PatchStatus | null;
  tree: string | null;
  date: string | null;
}

/**
 * Patches gathered into the series they were sent as, newest series first.
 *
 * A series is the unit the work was actually done in: thirteen ktd202x patches
 * are one piece of work, not thirteen. Within a series the original posting
 * order is kept, because patch 3 of 11 means nothing out of sequence.
 */
export function groupSeries(file: PatchFile): SeriesGroup[] {
  const patches = Array.isArray(file?.patches) ? file.patches : [];
  const byId = new Map<string, Patch[]>();

  for (const patch of patches) {
    const id = patch?.series?.id || patch?.subsystem || patch?.subject || "other";
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id)!.push(patch);
  }

  const groups: SeriesGroup[] = [...byId.entries()].map(([id, members]) => {
    const ordered = [...members].sort((a, b) => {
      const ai = a.series?.index ?? 0;
      const bi = b.series?.index ?? 0;
      if (ai !== bi) return ai - bi;
      return String(a.authorDate ?? "").localeCompare(String(b.authorDate ?? ""));
    });

    const statuses = new Set(ordered.map((patch) => patch.status));
    const versions = ordered.map((patch) => patch.series?.version).filter(Boolean) as number[];
    const trees = ordered.flatMap((patch) => patch.trees?.map((tree) => tree.name) ?? []);
    const named = trees.find((tree) => tree !== "mainline" && tree !== "linux-next") ?? trees[0] ?? null;

    const reached = ordered
      .map((patch) => patch.status)
      .reduce((best, status) => (STATUS_RANK[status] > STATUS_RANK[best] ? status : best), "posted" as PatchStatus);

    return {
      id,
      reached,
      label: /^[a-z0-9]+(-[a-z0-9]+)*$/.test(id) ? id.replace(/-/g, " ") : id,
      patches: ordered,
      version: versions.length ? Math.max(...versions) : null,
      status: statuses.size === 1 ? [...statuses][0] : null,
      tree: named,
      date: ordered.map((patch) => patch.authorDate).filter(Boolean).sort().at(-1) ?? null,
    };
  });

  /* Newest series first. A series is dated by its most recent patch, so a
     reroll moves the whole series back to the top where it belongs. */
  return groups.sort((a, b) => String(b.date ?? "").localeCompare(String(a.date ?? "")));
}


/** Highest wins, so a series is filed under the furthest it has got. */
const STATUS_RANK: Record<PatchStatus, number> = {
  posted: 0,
  queued: 1,
  mainline: 2,
  released: 3,
};

export interface StatusSection {
  status: PatchStatus;
  label: string;
  series: SeriesGroup[];
  patchCount: number;
}

/**
 * Series filed under the state they have reached, in order of progress.
 *
 * A series is filed by its furthest-along patch rather than split across
 * sections, because a series is one piece of work and halving it to satisfy a
 * heading would lose the thing the grouping is for. A series whose patches
 * disagree still says so on its own row.
 */
export function groupByStatus(file: PatchFile): StatusSection[] {
  const series = groupSeries(file);

  return STATUS_ORDER.map((status) => {
    const members = series.filter((group) => group.reached === status);
    return {
      status,
      label: STATUS_LABEL[status],
      series: members,
      patchCount: members.reduce((total, group) => total + group.patches.length, 0),
    };
  }).filter((section) => section.series.length > 0);
}
