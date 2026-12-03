// A parameter of a URL fragment (`#a=1&t=…`), shared by the start-up capture of
// /theme (pendingLink.ts) and the theme link reader (link.ts, the theme kit).
// Tiny and free of imports: it runs before the first render.

/** The value of `name` in a fragment (with or without its `#`), or null. Values are taken as written. */
export function fragmentParam(hash: string, name: string): string | null {
  const fragment = hash.replace(/^#/, '')
  if (!fragment) return null
  for (const part of fragment.split('&')) {
    const eq = part.indexOf('=')
    if (eq > 0 && part.slice(0, eq) === name) return part.slice(eq + 1)
  }
  return null
}
