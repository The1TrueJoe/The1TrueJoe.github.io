/**
 * Serialise a JSON-LD block for embedding in a `<script>` tag.
 *
 * `JSON.stringify` does not escape `<`, so any string reaching it that contains
 * `</script>` closes the block early and everything after it is parsed as HTML —
 * a real, executing script injection, not a theoretical one. Product titles,
 * note titles, summaries and tags all reach these blocks from Markdown that the
 * CMS writes, so this is the boundary where that has to be neutralised.
 *
 * `<` is the same character to a JSON parser and inert to the HTML parser,
 * so escaping it costs nothing and closes the hole for every field at once.
 *
 * Always use this instead of `set:html={JSON.stringify(...)}`.
 */
export const jsonLd = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");
