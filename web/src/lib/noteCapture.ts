// The Stream's composer reads the quick-add grammar (OpenSpec change notes-stream,
// design D3): `#name` places the note in a project and `@name` adds a label, as in
// quick add. Only a token that names an existing project or label becomes a chip;
// every other word, a heading's `# `, a member's `@` that names no label and any
// dismissed token stay text. Dates and the rest of quick add's grammar are not read:
// a note is words, not a schedule. Pure, so it is unit tested.
import { findLabel, type LabelRef } from './nlp'
import { matchProject, type ProjectRef } from './nlp/attributes'

export interface CaptureChip {
  kind: 'project' | 'label'
  /** The token as typed (`#home`, `@idea`): what Dismiss keeps as text. */
  token: string
  id: string
  name: string
  start: number
  end: number
}

export interface Capture {
  /** The text without the chips' tokens, ready to save as the note's Markdown. */
  body: string
  projectId: string | null
  labelIds: string[]
  chips: CaptureChip[]
}

// A token starts the text or follows white space, and runs to the next space or punctuation that ends a word.
const TOKEN = /(^|\s)([#@][\p{L}\p{N}_\-/]+)/gu

/** Reads the composer's text: `dismissed` holds tokens (as typed) the user turned back into text. */
export function readCapture(text: string, projects: readonly ProjectRef[], labels: readonly LabelRef[], dismissed: ReadonlySet<string> = new Set()): Capture {
  const chips: CaptureChip[] = []
  let projectId: string | null = null
  const labelIds: string[] = []
  // Code keeps its characters: nothing inside a fence or inline code is a token.
  const code = codeRanges(text)
  for (const m of text.matchAll(TOKEN)) {
    const token = m[2]
    const start = (m.index ?? 0) + m[1].length
    const end = start + token.length
    if (dismissed.has(token) || code.some(([a, b]) => start >= a && start < b)) continue
    if (token.startsWith('#')) {
      if (projectId) continue // the first project wins, as in quick add
      const p = matchProject(token, projects)
      if (!p) continue
      projectId = p.id
      chips.push({ kind: 'project', token, id: p.id, name: p.name, start, end })
    } else {
      const l = findLabel(token.slice(1), labels)
      if (!l) continue
      if (!labelIds.includes(l.id)) labelIds.push(l.id)
      chips.push({ kind: 'label', token, id: l.id, name: l.name, start, end })
    }
  }
  return { body: cut(text, chips), projectId, labelIds, chips }
}

/** The text with the chips' tokens taken out and the space before each closed up. */
function cut(text: string, chips: readonly CaptureChip[]): string {
  let out = text
  for (const c of [...chips].sort((x, y) => y.start - x.start)) {
    const before = out.slice(0, c.start)
    const after = out.slice(c.end)
    // "idea #home for" becomes "idea for"; a token at a line's end leaves no trailing space.
    out = /[ \t]$/.test(before) && (after === '' || /^[\s]/.test(after)) ? before.slice(0, -1) + after : before + after.replace(/^[ \t]/, '')
  }
  return out.trim()
}

/** The ranges of fenced blocks and inline code spans. */
function codeRanges(text: string): [number, number][] {
  const out: [number, number][] = []
  for (const m of text.matchAll(/```[\s\S]*?(?:```|$)|`[^`\n]*`/g)) out.push([m.index ?? 0, (m.index ?? 0) + m[0].length])
  return out
}

/**
 * The name a note without a title goes by (notes-stream D6): its first line of
 * words, with the Markdown that starts a line or marks a word taken off; "" when
 * the note has no words either.
 */
export function firstLineOf(text: string, max = 80): string {
  for (const raw of text.split('\n')) {
    const line = raw
      .replace(/^\s*(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s+)?|\d+[.)]\s+)/, '')
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/g, (_, a: string, b?: string) => b ?? a)
      .replace(/(\*\*|__|~~|`)/g, '')
      .replace(/(^|\W)[*_](\S[^*_]*)[*_](?=\W|$)/g, '$1$2')
      .trim()
    if (line && !/^```/.test(raw.trim())) return [...line].length > max ? `${[...line].slice(0, max - 1).join('')}…` : line
  }
  return ''
}
