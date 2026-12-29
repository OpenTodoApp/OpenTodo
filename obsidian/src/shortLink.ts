// The link of a sent line shown as a short "OpenTodo" link (GitHub issue 3547).
// The file keeps `[opentodo:: <server>/?task=<id>]` exactly as written (D8), so
// "already sent" and anything that reads the field still work; only the display
// changes: reading view through a post-processor, Live Preview through an editor
// decoration that steps aside on the line the cursor is on, like Obsidian's own links.

/** The text shown in place of the field. A name, so not translated. */
export const SHORT_TEXT = 'OpenTodo'

const FIELD = /\[opentodo::[ \t]*(https?:\/\/[^\]\s]+)[ \t]*\]/g

export interface LinkField {
  from: number
  to: number
  url: string
}

/** The `[opentodo:: <http(s) link>]` fields in a text, with their offsets. */
export function linkFields(text: string): LinkField[] {
  const out: LinkField[] = []
  for (const m of text.matchAll(FIELD)) out.push({ from: m.index, to: m.index + m[0].length, url: m[1] })
  return out
}

/** The short link element, for both views. */
export function shortLinkEl(doc: Document, url: string): HTMLAnchorElement {
  const a = doc.createElement('a')
  a.className = 'opentodo-short-link external-link'
  a.href = url
  a.title = url
  a.target = '_blank'
  a.rel = 'noopener nofollow'
  a.textContent = SHORT_TEXT
  return a
}

const OPEN = /\[opentodo::[ \t]*$/
const CLOSE = /^[ \t]*\]/

/**
 * Reading view: replaces each field in a rendered block by the short link. The
 * address is either still text, or a link Obsidian made of it between the text
 * `[opentodo:: ` and `]`; both are handled. Fields inside code are left alone.
 */
export function shortenRendered(el: HTMLElement): void {
  const doc = el.ownerDocument
  for (const a of Array.from(el.querySelectorAll('a'))) {
    const url = a.getAttribute('href') ?? ''
    if (a.classList.contains('opentodo-short-link') || !/^https?:\/\//.test(url) || a.textContent !== url) continue
    const before = a.previousSibling
    const after = a.nextSibling
    if (before?.nodeType !== 3 || after?.nodeType !== 3) continue
    const open = OPEN.exec(before.textContent ?? '')
    const close = CLOSE.exec(after.textContent ?? '')
    if (!open || !close) continue
    before.textContent = (before.textContent ?? '').slice(0, open.index)
    after.textContent = (after.textContent ?? '').slice(close[0].length)
    a.replaceWith(shortLinkEl(doc, url))
  }
  const walker = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */)
  const texts: Text[] = []
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!(n.parentElement?.closest('code, pre'))) texts.push(n as Text)
  }
  for (const t of texts) {
    const text = t.data
    const fields = linkFields(text)
    if (fields.length === 0) continue
    const parts: Node[] = []
    let at = 0
    for (const f of fields) {
      if (f.from > at) parts.push(doc.createTextNode(text.slice(at, f.from)))
      parts.push(shortLinkEl(doc, f.url))
      at = f.to
    }
    if (at < text.length) parts.push(doc.createTextNode(text.slice(at)))
    t.replaceWith(...parts)
  }
}
