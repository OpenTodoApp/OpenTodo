// One line of a note (OpenSpec change note-block-refs, design D1, D3, D4): a
// paragraph or a list item found by a mark at its end, ` ^k3f9a2`, that stays with
// it while the text around it changes. A reference keeps the link grammar and names
// the line in its label: `[Title#^k3f9a2](?note=<id>)`. Plain functions, loaded
// with the editor and the embed's chunk.

/** The mark at the end of a line: a space, `^` and six lower-case letters or digits. */
export const LINE_MARK = /[ \t]\^([a-z0-9]{6})[ \t]*$/
/** The line a reference's label names, after its title. */
const LABEL_MARK = /#\^([a-z0-9]{6})$/

const FENCE = /^ {0,3}(```+|~~~+)/
const ITEM = /^(\s*)(?:[-*+]|\d{1,9}[.)])[ \t]+(?:\[([ xX])\][ \t]+)?(.*)$/
const OTHER = /^ {0,3}(?:#{1,6}(?:[ \t]|$)|>|!\[|\||(?:[-*_][ \t]*){3,}$)/

export interface NoteLine {
  /** The index of the line that holds (or will hold) the mark. */
  at: number
  /** The line's text without its list marker or mark, as Markdown. */
  text: string
  /** The Markdown the line shows in place: an item keeps its marker and box. */
  source: string
  mark: string | null
}

/** The mark a reference's label names, or null. */
export function labelMark(label: string): string | null {
  return LABEL_MARK.exec(label)?.[1] ?? null
}

/** The text without the mark at its end. */
export function withoutMark(text: string): string {
  return text.replace(LINE_MARK, '')
}

/** Paragraphs and list items of a note, outside fenced code, in order (D1). */
export function noteLines(markdown: string): NoteLine[] {
  const lines = markdown.split(/\r\n|\r|\n/)
  const out: NoteLine[] = []
  let fence: string | null = null
  let para: number[] = []
  const flush = () => {
    if (para.length === 0) return
    const at = para[para.length - 1]
    const text = para.map((i) => lines[i].trim()).join('\n')
    out.push({ at, text: withoutMark(text), source: text, mark: LINE_MARK.exec(lines[at])?.[1] ?? null })
    para = []
  }
  lines.forEach((line, i) => {
    if (fence !== null) {
      if (line.trimStart().startsWith(fence)) fence = null
      return
    }
    const f = FENCE.exec(line)
    if (f) {
      flush()
      fence = f[1]
      return
    }
    if (!line.trim() || OTHER.test(line)) return flush()
    const item = ITEM.exec(line)
    if (item) {
      flush()
      if (item[3].trim()) out.push({ at: i, text: withoutMark(item[3].trim()), source: line.trimStart(), mark: LINE_MARK.exec(line)?.[1] ?? null })
      return
    }
    para.push(i)
  })
  flush()
  return out
}

/** The line with this mark, or null when the note no longer has it. */
export function lineOf(markdown: string, mark: string): NoteLine | null {
  if (!markdown.includes(`^${mark}`)) return null
  return noteLines(markdown).find((l) => l.mark === mark) ?? null
}

/** The line's words as they read: links as their labels, without emphasis or code marks. */
export function plainLine(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, (_, label: string) => label.replace(LABEL_MARK, ''))
    .replace(/(\*\*|__|~~|`)/g, '')
    .replace(/(^|\W)[*_](\S[^*_]*?)[*_](?=\W|$)/g, '$1$2')
    .replace(/\\(.)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The first words of a line, for a link that reads "Title › words" (D4). */
export function lineWords(text: string, max = 40): string {
  const plain = plainLine(text)
  if (plain.length <= max) return plain
  const cut = plain.slice(0, max)
  const space = cut.lastIndexOf(' ')
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`
}

/** A mark not yet in the text (D2). */
export function newMark(text: string, random: () => number = Math.random): string {
  const abc = 'abcdefghijklmnopqrstuvwxyz0123456789'
  for (;;) {
    let id = ''
    for (let i = 0; i < 6; i++) id += abc[Math.floor(random() * abc.length)]
    if (!text.includes(`^${id}`)) return id
  }
}

/**
 * The Markdown with `mark` at the end of the line that `line` describes (found again
 * by its text when lines moved meanwhile), and the line's mark; null when the line is gone.
 */
export function markLine(markdown: string, line: Pick<NoteLine, 'at' | 'source'>, random?: () => number): { markdown: string; mark: string } | null {
  const lines = noteLines(markdown)
  const found = lines.find((l) => l.at === line.at && l.source === line.source) ?? lines.find((l) => l.source === line.source)
  if (!found) return null
  if (found.mark) return { markdown, mark: found.mark }
  const mark = newMark(markdown, random)
  const rows = markdown.split(/\r\n|\r|\n/)
  rows[found.at] = `${rows[found.at].trimEnd()} ^${mark}`
  return { markdown: rows.join('\n'), mark }
}
