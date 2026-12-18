// A small, safe markdown subset for comment bodies and note projections
// (OpenSpec `comments-and-activity` D6, `editor-everywhere` D1): paragraphs with
// line breaks, headings, *emphasis*, **strong**, ~~strike~~, `inline code`,
// fenced code blocks, [links](https://…) and bare https:// links, bulleted,
// numbered and check lists, > block quotes, pipe tables, images that name an
// attachment (`![alt](attachment:<id>)`), links to a task, note or project of the
// app (`?task=<id>`, `?note=<id>`, `?project=<id>`, note-links D1) and
// @mentions the caller can resolve.
//
// The parser produces plain data; the React renderer (app/Markdown.tsx) turns it
// into elements, so raw HTML can never reach the DOM: `<script>` stays text.
// Links are kept for http(s) and mailto URLs, and links to other apps
// (zotero://…, app-links D3) are kept with `app`: they open only for a viewer who
// allowed their scheme. Anything else (javascript:, data:, relative paths) is
// shown as its text. No image is ever loaded from an
// address: `![x](https://…)` is a link named x. No dependency.

import { isAppLink } from './appLinkGrammar'

export type Inline =
  | { t: 'text'; v: string }
  | { t: 'code'; v: string }
  | { t: 'em' | 'strong' | 'strike'; c: Inline[] }
  /** `app`: a link into another app (app-links D3), clickable only for a viewer who allowed its scheme. */
  | { t: 'link'; href: string; c: Inline[]; app?: true }
  /** A link to a task, note or project of this app (Make subtask, note-links D1). */
  | { t: 'ref'; kind: 'task' | 'note' | 'project'; id: string; c: Inline[]; line?: string }
  /** `@token` of a member the caller resolved. */
  | { t: 'mention'; v: string }
  | { t: 'br' }

export type Block =
  | { t: 'p'; c: Inline[] }
  | { t: 'pre'; v: string; lang?: string }
  | { t: 'quote'; c: Block[] }
  | { t: 'list'; ordered: boolean; start: number; items: Block[][]; checks?: (boolean | null)[] }
  | { t: 'h'; level: number; c: Inline[] }
  | { t: 'table'; align: (string | null)[]; head: Inline[][]; rows: Inline[][][] }
  /** An embedded attachment of the same task (resolved by the renderer). */
  | { t: 'img'; id: string; alt: string }
  /** Another note shown in place, `![Title](?note=<id>)` alone on a line; `Title#Heading` shows one section (note-embeds D1). */
  | { t: 'embed'; id: string; label: string }

/** What the caller can resolve while parsing: mention tokens of members. */
export interface MarkdownOptions {
  mention?: (token: string) => boolean
}

const LIST = /^ {0,3}([-*+]|(\d{1,9})[.)])\s+(.*)$/
const FENCE = /^ {0,3}(```+|~~~+)\s*([^`\s]*)/
const IMAGE = /^ {0,3}!\[((?:\\.|[^\]\\])*)\]\(attachment:([A-Za-z0-9_-]+)\)\s*$/
const EMBED = /^ {0,3}!\[((?:\\.|[^\]\\])*)\]\(\?note=([A-Za-z0-9_-]+)\)\s*$/
const RULE_CELL = /^:?-+:?$/
const REF_HREF = /^\?(task|note|project)=([A-Za-z0-9_-]+)$/
/** A line's mark at the end of a paragraph (note-block-refs D1), dropped when rendered. */
const LINE_MARK = /[ \t]\^[a-z0-9]{6}[ \t]*$/

/**
 * The rel of every link written by a user (comments, notes): no referrer, no
 * opener, and no search or link value for spam (OpenSpec `demo-sandboxes` D5;
 * applies on every instance).
 */
export const LINK_REL = 'nofollow ugc noopener noreferrer'

/** Only absolute http(s) and mailto links are rendered as links. */
export function safeHref(url: string): string | null {
  const u = url.trim()
  return /^(https?:\/\/|mailto:)[^\s]+$/i.test(u) ? u : null
}

/**
 * The bare http(s) address that starts at s[i], if one does: at the start or after a
 * space or `(`, up to the next space or `<`, without trailing punctuation. Raw
 * addresses read as links wherever notes are shown, in this renderer and in the
 * editor (bare-links D1).
 */
export function bareUrlAt(s: string, i: number): string | null {
  if (!/^https?:\/\//i.test(s.slice(i, i + 8)) || (i > 0 && !/[\s(]/.test(s[i - 1]))) return null
  const url = /^[^\s<]+/.exec(s.slice(i))![0].replace(/[.,:;!?)]+$/, '')
  return safeHref(url)
}

/** Every bare http(s) address in a text, with its offsets (bare-links D1). */
export function bareUrls(s: string): { from: number; to: number; href: string }[] {
  const out: { from: number; to: number; href: string }[] = []
  for (let i = s.search(/https?:\/\//i); i >= 0 && i < s.length; ) {
    const url = bareUrlAt(s, i)
    if (url) {
      out.push({ from: i, to: i + url.length, href: url })
      i += url.length
    } else i++
    const next = s.slice(i).search(/https?:\/\//i)
    i = next < 0 ? -1 : i + next
  }
  return out
}

/** Table cells: split on unescaped `|`, outer pipes dropped, `\|` read as `|`. */
function cells(line: string): string[] {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  const out: string[] = []
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      cur += '|'
      i++
    } else if (s[i] === '|') {
      out.push(cur)
      cur = ''
    } else cur += s[i]
  }
  if (cur.trim() || !line.trim().endsWith('|')) out.push(cur)
  return out.map((c) => c.trim())
}

function isTableStart(lines: string[], i: number): boolean {
  if (!lines[i].includes('|') || i + 1 >= lines.length) return false
  const rule = cells(lines[i + 1])
  return rule.length === cells(lines[i]).length && rule.every((c) => RULE_CELL.test(c))
}

function startsBlock(lines: string[], i: number): boolean {
  const l = lines[i]
  return FENCE.test(l) || /^ {0,3}>/.test(l) || !!LIST.exec(l) || /^ {0,3}#{1,6}(?:[ \t]|$)/.test(l) || IMAGE.test(l) || isTableStart(lines, i)
}

export function parseMarkdown(src: string, depth = 0, opts: MarkdownOptions = {}): Block[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const out: Block[] = []
  const inline = (s: string) => parseInline(s, 0, opts)
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i++
      continue
    }
    const fence = FENCE.exec(line)
    if (fence) {
      const body: string[] = []
      i++
      while (i < lines.length && !lines[i].trimStart().startsWith(fence[1])) body.push(lines[i++])
      i++ // closing fence (or end of input)
      out.push({ t: 'pre', v: body.join('\n'), ...(fence[2] ? { lang: fence[2] } : {}) })
      continue
    }
    if (/^ {0,3}>/.test(line) && depth < 8) {
      const body: string[] = []
      while (i < lines.length && /^ {0,3}>/.test(lines[i])) body.push(lines[i++].replace(/^ {0,3}> ?/, ''))
      out.push({ t: 'quote', c: parseMarkdown(body.join('\n'), depth + 1, opts) })
      continue
    }
    const heading = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/.exec(line)
    if (heading) {
      // The closing #s are a sequence only after a space: `# C#` keeps its #, as CommonMark reads it.
      const text = (heading[2] ?? '').replace(/[ \t]+#+[ \t]*$/, '')
      out.push({ t: 'h', level: heading[1].length, c: inline(text) })
      i++
      continue
    }
    const img = IMAGE.exec(line)
    if (img) {
      out.push({ t: 'img', id: img[2], alt: img[1].replace(/\\(.)/g, '$1') })
      i++
      continue
    }
    const embed = EMBED.exec(line)
    if (embed) {
      out.push({ t: 'embed', id: embed[2], label: embed[1].replace(/\\(.)/g, '$1') })
      i++
      continue
    }
    if (isTableStart(lines, i)) {
      const align = cells(lines[i + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.startsWith(':') ? 'left' : c.endsWith(':') ? 'right' : null))
      const row = (l: string) => align.map((_, k) => inline(cells(l)[k] ?? ''))
      const head = row(lines[i])
      const rows: Inline[][][] = []
      i += 2
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) rows.push(row(lines[i++]))
      out.push({ t: 'table', align, head, rows })
      continue
    }
    const first = LIST.exec(line)
    if (first && depth < 8) {
      const ordered = !!first[2]
      const list: Block[][] = []
      const checks: (boolean | null)[] = []
      while (i < lines.length) {
        const m = LIST.exec(lines[i])
        if (!m || !!m[2] !== ordered) break
        const box = /^\[([ xX])\]\s+(.*)$/.exec(m[3])
        checks.push(box ? box[1] !== ' ' : null)
        const item = [box ? box[2] : m[3]]
        i++
        // Indented lines continue the item (and may hold a nested list).
        while (i < lines.length && (/^\s{2,}\S/.test(lines[i]) || (!lines[i].trim() && /^\s{2,}\S/.test(lines[i + 1] ?? '')))) {
          item.push(lines[i++].replace(/^\s{2,4}/, ''))
        }
        list.push(parseMarkdown(item.join('\n'), depth + 1, opts))
      }
      out.push({ t: 'list', ordered, start: ordered ? Number(first[2]) : 1, items: list, ...(checks.some((c) => c !== null) ? { checks } : {}) })
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && (para.length === 0 || !startsBlock(lines, i))) para.push(lines[i++].trim())
    // A line's mark (note-block-refs D5) is never shown.
    out.push({ t: 'p', c: inline(para.join('\n').replace(LINE_MARK, '')) })
  }
  return out
}

const PUNCT = /[!-/:-@[-`{-~]/

export function parseInline(s: string, depth = 0, opts: MarkdownOptions = {}): Inline[] {
  const out: Inline[] = []
  let text = ''
  const flush = () => {
    if (text) out.push({ t: 'text', v: text })
    text = ''
  }
  let i = 0
  while (i < s.length) {
    const ch = s[i]
    if (ch === '\\' && i + 1 < s.length && PUNCT.test(s[i + 1])) {
      text += s[i + 1]
      i += 2
      continue
    }
    if (ch === '\n') {
      flush()
      out.push({ t: 'br' })
      i++
      continue
    }
    if (ch === '`') {
      const run = /^`+/.exec(s.slice(i))![0]
      const end = s.indexOf(run, i + run.length)
      if (end > 0) {
        flush()
        out.push({ t: 'code', v: s.slice(i + run.length, end).replace(/\n/g, ' ') })
        i = end + run.length
        continue
      }
      text += run
      i += run.length
      continue
    }
    if (ch === '@' && opts.mention && !/[\p{L}\p{N}]/u.test(s[i - 1] ?? '')) {
      const m = /^@([\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)*)/u.exec(s.slice(i))
      if (m && opts.mention(m[1])) {
        flush()
        out.push({ t: 'mention', v: m[1] })
        i += m[0].length
        continue
      }
    }
    // `![name](address)` from the web is a link named "name": nothing is loaded.
    const at = ch === '!' && s[i + 1] === '[' ? i + 1 : ch === '[' ? i : -1
    if (at >= 0 && depth < 4) {
      const close = s.indexOf('](', at + 1)
      const end = close > 0 ? s.indexOf(')', close + 2) : -1
      if (close > 0 && end > 0 && !s.slice(at + 1, close).includes('[')) {
        const target = s.slice(close + 2, end).trim()
        const ref = REF_HREF.exec(target)
        const href = safeHref(target)
        const app = !href && isAppLink(target)
        // `Title#^mark` links to one line of a note (note-block-refs D3): the label reads as the title.
        const mark = ref && /#\^([a-z0-9]{6})$/.exec(s.slice(at + 1, close))
        const label = parseInline(s.slice(at + 1, mark ? close - 8 : close), depth + 1, opts)
        flush()
        if (ref) out.push({ t: 'ref', kind: ref[1] as 'task', id: ref[2], c: label, ...(mark ? { line: mark[1] } : {}) })
        else if (href) out.push({ t: 'link', href, c: label })
        else if (app) out.push({ t: 'link', href: target, c: label, app: true })
        else out.push(...label)
        i = end + 1
        continue
      }
    }
    if (ch === 'h' || ch === 'H') {
      const url = bareUrlAt(s, i)
      if (url) {
        flush()
        out.push({ t: 'link', href: url, c: [{ t: 'text', v: url }] })
        i += url.length
        continue
      }
    }
    if (ch === '~' && s[i + 1] === '~' && depth < 4) {
      const end = s.indexOf('~~', i + 2)
      if (end > i + 2 && !/\s/.test(s[i + 2]) && !/\s/.test(s[end - 1])) {
        flush()
        out.push({ t: 'strike', c: parseInline(s.slice(i + 2, end), depth + 1, opts) })
        i = end + 2
        continue
      }
    }
    if ((ch === '*' || ch === '_') && depth < 4) {
      const prev = i > 0 ? s[i - 1] : ' '
      // Intraword underscores (snake_case) are literal.
      if (ch === '_' && /[\p{L}\p{N}]/u.test(prev)) {
        text += ch
        i++
        continue
      }
      const dbl = s[i + 1] === ch
      const delim = dbl ? ch + ch : ch
      const start = i + delim.length
      let end = s.indexOf(delim, start)
      // A single delimiter must not match half of a double one.
      while (!dbl && end > 0 && s[end + 1] === ch) end = s.indexOf(delim, end + 2)
      if (end > start && !/\s/.test(s[start]) && !/\s/.test(s[end - 1])) {
        flush()
        out.push({ t: dbl ? 'strong' : 'em', c: parseInline(s.slice(start, end), depth + 1, opts) })
        i = end + delim.length
        continue
      }
    }
    text += ch
    i++
  }
  flush()
  return out
}

/** The attachment ids a Markdown text embeds (`![…](attachment:<id>)` lines). */
export function embeddedIds(markdown: string): string[] {
  const out = new Set<string>()
  for (const m of markdown.matchAll(/!\[(?:\\.|[^\]\\])*\]\(attachment:([A-Za-z0-9_-]+)\)/g)) out.add(m[1])
  return [...out]
}
