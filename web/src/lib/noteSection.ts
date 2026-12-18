// One section of a note (OpenSpec change note-embeds, design D2): an embed
// `![Title#Heading](?note=<id>)` shows the heading's section, from the heading to
// the next heading of the same or a higher level. Headings inside fenced code
// blocks do not count. Plain functions, loaded with the embed's chunk.

import { lineOf } from './blockRef'

const FENCE = /^ {0,3}(```+|~~~+)/
const HEADING = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/

export interface NoteHeading {
  level: number
  text: string
}

/** Walks the lines of a note outside fenced blocks: the heading on each line, or null. */
function headingLines(markdown: string): { line: string; heading: NoteHeading | null }[] {
  const out: { line: string; heading: NoteHeading | null }[] = []
  let fence: string | null = null
  for (const line of markdown.split(/\r\n|\r|\n/)) {
    if (fence !== null) {
      if (line.trimStart().startsWith(fence)) fence = null
      out.push({ line, heading: null })
      continue
    }
    const f = FENCE.exec(line)
    if (f) {
      fence = f[1]
      out.push({ line, heading: null })
      continue
    }
    const h = HEADING.exec(line)
    out.push({ line, heading: h ? { level: h[1].length, text: h[2].trim() } : null })
  }
  return out
}

/** The headings of a note, in order. */
export function headingsOf(markdown: string): NoteHeading[] {
  return headingLines(markdown).flatMap((l) => (l.heading?.text ? [l.heading] : []))
}

const same = (a: string, b: string) => a.trim().localeCompare(b.trim(), undefined, { sensitivity: 'accent' }) === 0

/**
 * The section under the first heading named `heading` (its heading included), or null
 * when the note has none; `^k3f9a2` names one line by its mark (note-block-refs D4).
 */
export function sectionOf(markdown: string, heading: string): string | null {
  if (/^\^[a-z0-9]{6}$/.test(heading)) return lineOf(markdown, heading.slice(1))?.source ?? null
  const lines = headingLines(markdown)
  const start = lines.findIndex((l) => l.heading && same(l.heading.text, heading))
  if (start < 0) return null
  const level = lines[start].heading!.level
  let end = start + 1
  while (end < lines.length && !(lines[end].heading && lines[end].heading!.level <= level)) end++
  return lines.slice(start, end).map((l) => l.line).join('\n').trimEnd()
}

/**
 * What an embed's label asks for: the text after its last `#` names a section when
 * the note has a heading of that name; otherwise the whole note (a title such as
 * "C# notes" keeps its `#`).
 */
export function embedPart(label: string, markdown: string): { section: string | null; text: string } {
  const at = label.lastIndexOf('#')
  if (at > 0) {
    const name = label.slice(at + 1).trim()
    const part = name ? sectionOf(markdown, name) : null
    if (part !== null) return { section: name, text: part }
  }
  return { section: null, text: markdown }
}
