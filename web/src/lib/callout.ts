// Callouts (OpenSpec change note-callouts): a quote whose first line is `[!NOTE]`,
// `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]` or `[!CAUTION]` is drawn as a coloured box with
// its kind's name, the way GitHub and Obsidian draw it. The note stores the quote as
// written, so other Markdown readers see the same callout.
import { t } from './i18n'
import type { Block, Inline } from './markdown'

export const CALLOUT_KINDS = ['note', 'tip', 'important', 'warning', 'caution'] as const
export type CalloutKind = (typeof CALLOUT_KINDS)[number]

const MARKER = /^\[!(note|tip|important|warning|caution)\]/i

/** The callout a quote's text starts with, and the length of its marker, or null. */
export function calloutAt(text: string): { kind: CalloutKind; length: number } | null {
  const m = MARKER.exec(text)
  return m ? { kind: m[1].toLowerCase() as CalloutKind, length: m[0].length } : null
}

/**
 * A rendered quote's callout (the kind, and its blocks without the marker), or null
 * for an ordinary quote. Text right after the marker on its line stays as the first
 * line of the box.
 */
export function calloutOfQuote(blocks: Block[]): { kind: CalloutKind; blocks: Block[] } | null {
  const first = blocks[0]
  if (first?.t !== 'p') return null
  const head = first.c[0]
  if (head?.t !== 'text') return null
  const found = calloutAt(head.v)
  if (!found) return null
  const rest = head.v.slice(found.length).replace(/^[ \t]*\n?/, '')
  let c: Inline[] = rest ? [{ t: 'text', v: rest }, ...first.c.slice(1)] : first.c.slice(1)
  if (c[0]?.t === 'br') c = c.slice(1)
  return { kind: found.kind, blocks: c.length ? [{ t: 'p', c }, ...blocks.slice(1)] : blocks.slice(1) }
}

/** A callout kind's name, as the box shows it. */
export function calloutName(kind: CalloutKind): string {
  switch (kind) {
    case 'note': return t('Note')
    case 'tip': return t('Tip')
    case 'important': return t('Important')
    case 'warning': return t('Warning')
    case 'caution': return t('Caution')
  }
}
