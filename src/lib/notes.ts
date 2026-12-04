import { getCollection, type CollectionEntry } from "astro:content";

export type Note = CollectionEntry<"notes">;

/** Long enough that a year of writing is one or two pages, short enough that a
    page stays a page. */
export const PAGE_SIZE = 20;

export async function getNotes() {
  return (await getCollection("notes", ({ data }) => !data.draft)).sort(
    (a, b) => b.data.date.valueOf() - a.data.date.valueOf()
  );
}

/** Dates are authored as plain `YYYY-MM-DD` and parsed as UTC midnight, so
    format them in UTC too — otherwise anywhere west of Greenwich renders the
    day before. */
export const formatDate = (date: Date, month: "short" | "long" = "short") =>
  date.toLocaleDateString("en-US", { year: "numeric", month, day: "numeric", timeZone: "UTC" });

/** A tag's URL segment. Two tags that differ only in case or punctuation would
    collide here, which is the right outcome — they are the same tag. */
export const tagSlug = (tag: string) =>
  tag
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** Every tag in use, with its notes and the label as it was first written. */
export async function getTags(notes: Note[]) {
  const tags = new Map<string, { label: string; notes: Note[] }>();

  for (const note of notes) {
    for (const tag of note.data.tags) {
      const slug = tagSlug(tag);
      if (!slug) continue;
      const existing = tags.get(slug) ?? { label: tag, notes: [] };
      existing.notes.push(note);
      tags.set(slug, existing);
    }
  }

  return [...tags.entries()]
    .map(([slug, value]) => ({ slug, ...value }))
    .sort((a, b) => b.notes.length - a.notes.length || a.label.localeCompare(b.label));
}
