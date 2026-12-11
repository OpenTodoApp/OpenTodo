// A web address in a row's title reads short (OpenSpec change inbox-row-polish D3,
// task-list-presentation "A web address in a row's title reads short"): a display
// transform only. Nothing is stored; every editor, search and export reads the title.

/** An http(s) address in free text, as `lib/share.ts` finds one. */
const ADDRESS = /https?:\/\/[^\s<>"]+/gi
/** Punctuation that ends a sentence rather than the address. */
const TRAILING = /[.,;:!?)\]}'"]+$/
/** The longest last path segment shown whole; a longer one is cut and ends in "…". */
export const SEGMENT_MAX = 24

function decode(s: string): string {
  try { return decodeURIComponent(s) } catch { return s }
}

/** One address as host (no `www.`), then `/…/` and its last path segment; the host alone without a path. */
export function shortenAddress(address: string): string {
  const rest = address.replace(/^https?:\/\//i, '')
  const end = rest.search(/[/?#]/)
  const host = (end === -1 ? rest : rest.slice(0, end)).replace(/^[^@]*@/, '').replace(/^www\./i, '')
  const path = end === -1 ? '' : rest.slice(end).replace(/[?#].*$/, '')
  const segments = path.split('/').filter(Boolean)
  if (segments.length === 0) return host
  const chars = [...decode(segments[segments.length - 1])]
  const last = chars.length > SEGMENT_MAX ? `${chars.slice(0, SEGMENT_MAX).join('')}…` : chars.join('')
  return segments.length === 1 ? `${host}/${last}` : `${host}/…/${last}`
}

/** The title with every web address in it shortened, and whether any was. */
export function shortAddresses(title: string): { text: string; shortened: boolean } {
  let shortened = false
  const text = title.replace(ADDRESS, (match) => {
    const tail = match.match(TRAILING)?.[0] ?? ''
    const address = tail ? match.slice(0, -tail.length) : match
    const short = shortenAddress(address)
    if (short !== address) shortened = true
    return short + tail
  })
  return { text, shortened }
}
