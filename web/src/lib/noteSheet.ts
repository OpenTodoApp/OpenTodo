// What a note shows as a sheet (OpenSpec change notes-sheets, design D2): its first file
// apart, so a picture can run across the top, and the start of its Markdown, cut between
// lines and never inside a drawing. Pure: the card renders it (app/notes/NoteSheet.tsx).
import { drawKind } from './drawKind'

/** About what fits a sheet; a drawing under way is finished up to DRAWING_MAX. */
const BODY_MAX = 900
const DRAWING_MAX = 4000

const FILE = /^ {0,3}!\[((?:\\.|[^\]\\])*)\]\(attachment:([A-Za-z0-9_-]+)(?: "(?:small|medium)")?\)\s*$/
const EMBED = /^( {0,3})!(\[(?:\\.|[^\]\\])*\]\(\?note=[A-Za-z0-9_-]+\))\s*$/
/** A list line with nothing on it yet, such as a template's empty box. */
const EMPTY_ITEM = /^\s*(?:[-*+]|\d+[.)])(?:\s+\[[ xX]\])?\s*$/
const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([\w-]*)/

export interface SheetContent {
  /** The note's first embedded file (a picture or a recording). */
  file: string | null
  /** The start of the note's Markdown, without its files. */
  body: string
  /** The note opens with a quote (not a callout): it is set large. */
  quote: boolean
}

/** `skipFirst` drops the line an untitled note is named by. */
export function sheetOf(text: string, skipFirst = false): SheetContent {
  const out: string[] = []
  let file: string | null = null
  let size = 0
  let fence: { mark: string; from: number; drawn: boolean } | null = null
  let skip = skipFirst
  for (const line of text.split('\n')) {
    if (fence) {
      out.push(line)
      size += line.length
      if (line.trim().startsWith(fence.mark) && !line.trim().slice(fence.mark.length).trim()) fence = null
      // Code is cut and closed; a drawing cut short would not draw, so it is left out.
      else if (size > (fence.drawn ? DRAWING_MAX : BODY_MAX)) break
      continue
    }
    if (size > BODY_MAX) break
    const picture = FILE.exec(line)
    if (picture) {
      file ??= picture[2]
      continue
    }
    if (EMPTY_ITEM.test(line)) continue
    if (skip && line.trim()) {
      skip = false
      if (!FENCE.test(line)) continue
    }
    const open = FENCE.exec(line)
    if (open) fence = { mark: open[1], from: out.length, drawn: !!drawKind(open[2]) }
    // Another note reads as its link: a sheet does not draw a note inside a note.
    out.push(line.replace(EMBED, '$1$2'))
    size += line.length
  }
  if (fence?.drawn) out.length = fence.from
  else if (fence) out.push(fence.mark)
  const body = out.join('\n').trim()
  return { file, body, quote: /^>(?!\s*\[!)/.test(body) }
}
