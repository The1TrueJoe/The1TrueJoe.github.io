/**
 * The shape kernel-patch-tracker writes into src/data/patches.json, and the
 * grouping the page renders.
 *
 * The file is written by a scheduled workflow, not by hand, so everything here
 * reads it defensively: a run that failed partway leaves a file with fewer
 * trees in it, and the page should still render what it does have.
 */

export type PatchStatus = "released" | "mainline" | "queued" | "posted";

export interface Patch {
  subject: string;
  subsystem: string | null;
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

/** Short, absolute, and unambiguous — a kernel patch has no "last Tuesday". */
export function formatDate(value: string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return null;
  return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}
