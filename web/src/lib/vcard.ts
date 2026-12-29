// Reads a vCard file on the device (OpenSpec change people, design D5): versions 2.1
// to 4.0, as phones, iCloud, Google and Outlook write them. Photos and fields
// People does not keep are left out. Pure: the caller decides who is saved.
import type { PersonInput } from './personActions'
import { readDay } from './touch'
import type { PersonDate, PersonWay } from './types'

export const VCARD_MAX_BYTES = 50 * 1024 * 1024
export const VCARD_MAX_CARDS = 5000
const NAME_MAX = 80
const TEXT_MAX = 10_000
/** A longer property is none of what is kept here; the rest of it is dropped. */
const LINE_MAX = 131_072

interface Property { group: string; name: string; types: string[]; value: string; omitYear: string }

/** Properties whose value is a file: their folded lines are dropped, not joined. */
const FILES = /^(?:[\w-]+\.)?(?:PHOTO|LOGO|SOUND|KEY)[;:]/i

const PRINTABLE = /^[^:]*;(?:ENCODING=)?QUOTED-PRINTABLE[;:]/i

/** Joins folded lines: those that begin with a space, and quoted-printable ones that end with "=". */
function* unfold(text: string): Generator<string> {
  let parts: string[] = []
  let size = 0
  let skip = false
  let printable = false
  let soft = false
  for (const raw of text.split(/\r\n|\n|\r/)) {
    const folded: boolean = !soft && (raw.startsWith(' ') || raw.startsWith('\t'))
    if (!soft && !folded) {
      if (parts.length) yield parts.join('')
      parts = []
      size = 0
      skip = FILES.test(raw)
      printable = PRINTABLE.test(raw)
    }
    const piece: string = folded ? raw.slice(1) : raw
    soft = !skip && printable && piece.endsWith('=')
    if (skip || size >= LINE_MAX) continue
    parts.push((soft ? piece.slice(0, -1) : piece).slice(0, LINE_MAX - size))
    size += piece.length
  }
  if (parts.length) yield parts.join('')
}

function quotedPrintable(value: string): string {
  const bytes: number[] = []
  for (let i = 0; i < value.length; i++) {
    const hex = value[i] === '=' ? value.slice(i + 1, i + 3) : ''
    if (/^[0-9a-f]{2}$/i.test(hex)) { bytes.push(parseInt(hex, 16)); i += 2 } else bytes.push(...new TextEncoder().encode(value[i]))
  }
  return decode(new Uint8Array(bytes))
}

/** The file's text: UTF-8, else the Latin alphabet older phones write. */
export function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

function parse(line: string): Property | null {
  // The colon that ends the name is the first one outside quotes.
  let quoted = false
  let end = -1
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') quoted = !quoted
    else if (line[i] === ':' && !quoted) { end = i; break }
  }
  if (end < 1) return null
  const [head, ...params] = line.slice(0, end).split(';')
  const dot = head.indexOf('.')
  const types: string[] = []
  let printable = false
  let omitYear = ''
  for (const p of params) {
    // Version 2.1 writes TEL;HOME: for TEL;TYPE=HOME:
    const [key, value] = p.includes('=') ? [p.slice(0, p.indexOf('=')).toUpperCase(), p.slice(p.indexOf('=') + 1)] : ['TYPE', p]
    if (value.toUpperCase() === 'QUOTED-PRINTABLE') printable = true
    else if (key === 'X-APPLE-OMIT-YEAR') omitYear = value
    else if (key === 'TYPE') types.push(...value.replaceAll('"', '').toLowerCase().split(','))
  }
  const value = line.slice(end + 1)
  return { group: dot > 0 ? head.slice(0, dot).toUpperCase() : '', name: head.slice(dot + 1).toUpperCase(), types, value: printable ? quotedPrintable(value) : value, omitYear }
}

const unescape = (s: string) => s.replace(/\\([\s\S])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c)).trim()

/** Cuts at a separator that is not escaped. */
function split(s: string, separator: string): string[] {
  const out: string[] = []
  let start = 0
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\') i++
    else if (s[i] === separator) { out.push(unescape(s.slice(start, i))); start = i + 1 }
  }
  return [...out, unescape(s.slice(start))]
}

const cut = (s: string, max: number) => [...s].slice(0, max).join('').trim()
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim()
const KINDS: Partial<Record<string, PersonWay['kind']>> = { TEL: 'phone', EMAIL: 'email', URL: 'link', ADR: 'address' }

/**
 * Their birthday: 19860105, 1986-01-05, --0105 or --01-05. Apple writes a day without a
 * year in the year its X-APPLE-OMIT-YEAR names.
 */
function birthday(card: Property[]): PersonDate[] {
  for (const p of card) {
    const m = p.name === 'BDAY' && /^(\d{4}|--)-?(\d\d)-?(\d\d)(?:T.*)?$/.exec(p.value.trim())
    if (!m) continue
    const date = `${m[1] === '--' || m[1] === p.omitYear ? '-' : m[1]}-${m[2]}-${m[3]}`
    if (readDay(date)) return [{ kind: 'birthday', label: '', date }]
  }
  return []
}

function person(card: Property[]): PersonInput | null {
  // Apple writes a label of one's own as item1.X-ABLabel beside item1.TEL, its own ones as _$!<School>!$_.
  const labels = new Map(card.filter((p) => p.group && p.name === 'X-ABLABEL').map((p) => [p.group, unescape(p.value).replace(/^_\$!<(.*)>!\$_$/, '$1')]))
  const first = (name: string) => card.find((p) => p.name === name && p.value.trim())
  const text = (name: string) => unescape(first(name)?.value ?? '')
  const ways: PersonWay[] = []
  for (const p of card) {
    const kind = KINDS[p.name]
    if (!kind) continue
    const parts = kind === 'address' ? split(p.value, ';') : []
    // Post box, extended, street, town, region, code, country: street first, then code and town.
    const value = kind === 'address'
      ? [parts[1], parts[2], parts[0], oneLine(`${parts[5] ?? ''} ${parts[3] ?? ''}`), parts[4], parts[6]].filter(Boolean).map((x) => oneLine(x!)).join(', ')
      : oneLine(unescape(p.value).replace(/\p{Cc}/gu, (c) => (c === '\n' || c === '\t' ? ' ' : ''))).replace(/^(?:(?:tel|mailto):\s*)+/i, '')
    const type = p.types.find((x) => ['cell', 'mobile', 'work', 'home'].includes(x))
    if (value) ways.push({ kind, label: labels.get(p.group) ?? (type === 'cell' ? 'mobile' : type ?? ''), value })
  }
  const n = split(first('N')?.value ?? '', ';')
  const org = split(first('ORG')?.value ?? '', ';').filter(Boolean).join(', ')
  const full = [text('FN'), [n[1], n[2], n[0]].filter(Boolean).join(' '), org, ways[0]?.value ?? ''].map(oneLine).find(Boolean)
  if (!full) return null
  // Cut before it is compared: a company too long for a name is kept whole in about.
  const name = cut(full, NAME_MAX)
  return {
    name, nickname: cut(split(first('NICKNAME')?.value ?? '', ',').filter(Boolean).join(', '), NAME_MAX), ways,
    about: cut([text('TITLE'), org === name ? '' : org].filter(Boolean).join(', '), TEXT_MAX), remember: cut(text('NOTE'), TEXT_MAX), dates: birthday(card),
  }
}

/** The people of a vCard file in its order; the groups an address book keeps are not people. */
export function readVcards(text: string): PersonInput[] {
  const out: PersonInput[] = []
  let card: Property[] | null = null
  for (const line of unfold(text.replace(/^\uFEFF/, ''))) {
    const p = parse(line)
    if (!p) continue
    const edge = p.value.trim().toUpperCase() === 'VCARD'
    if (p.name === 'BEGIN' && edge) card = []
    else if (p.name === 'END' && edge && card) {
      const group = card.some((x) => (x.name === 'KIND' || x.name === 'X-ADDRESSBOOKSERVER-KIND') && x.value.trim().toLowerCase() === 'group')
      const who = group ? null : person(card)
      // One past the limit is enough to know that the file has too many.
      if (who && out.push(who) > VCARD_MAX_CARDS) return out
      card = null
    } else card?.push(p)
  }
  return out
}
