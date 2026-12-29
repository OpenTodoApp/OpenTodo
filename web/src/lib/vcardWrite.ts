// Writes people as vCards on the device (OpenSpec change people-vcard), in version 3.0,
// which phones, iCloud, Google and Outlook all read. A card holds what an address book
// is for; what the user keeps to themselves about somebody stays out of it.
import { waysOf } from './persons'
import { datesOf, readDay } from './touch'
import type { Person, PersonWay } from './types'

const PROPERTY: Record<PersonWay['kind'], string> = { phone: 'TEL', email: 'EMAIL', link: 'URL', address: 'ADR' }
const TYPES: Partial<Record<string, string>> = { home: 'HOME', work: 'WORK', mobile: 'CELL' }
/** The year Apple writes for a birthday without one. */
const NO_YEAR = '1604'

const escape = (s: string): string =>
  s.trim().replace(/\r\n?/g, '\n').replace(/[^\P{Cc}\n\t]/gu, '').replace(/[\\;,]/g, '\\$&').replaceAll('\n', '\\n')

const encoder = new TextEncoder()

/** A line of at most 75 bytes, the rest on lines that begin with a space. */
function fold(line: string): string {
  let out = ''
  let size = 0
  for (const c of line) {
    const n = encoder.encode(c).length
    if (size + n > 75) { out += '\r\n '; size = 1 }
    out += c
    size += n
  }
  return `${out}\r\n`
}

/** One person as a card: name, nickname, how to reach them and, while they live, their birthday. */
export function writeVcard(p: Pick<Person, 'id' | 'name' | 'nickname' | 'ways' | 'dates' | 'died_on'>): string {
  // The last word is taken for the surname, which only sorts the list; FN is the name shown.
  const name = p.name.trim()
  const cut = name.lastIndexOf(' ')
  const [given, family] = cut < 0 ? [name, ''] : [name.slice(0, cut), name.slice(cut + 1)]
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `UID:${escape(p.id)}`, `N:${escape(family)};${escape(given)};;;`, `FN:${escape(name)}`]
  if (p.nickname?.trim()) lines.push(`NICKNAME:${escape(p.nickname)}`)
  let item = 0
  for (const w of waysOf(p)) {
    const type = TYPES[w.label.trim().toLowerCase()]
    const own = !type && !!w.label.trim()
    if (own) item++
    const value = w.kind === 'address' ? `;;${escape(w.value)};;;;` : escape(w.value)
    lines.push(`${own ? `item${item}.` : ''}${PROPERTY[w.kind]}${type ? `;TYPE=${type}` : ''}:${value}`)
    if (own) lines.push(`item${item}.X-ABLabel:${escape(w.label)}`)
  }
  const born = p.died_on ? undefined : datesOf(p).find((d) => d.kind === 'birthday' && readDay(d.date))?.date
  if (born) lines.push(born.startsWith('--') ? `BDAY;X-APPLE-OMIT-YEAR=${NO_YEAR}:${NO_YEAR}${born.slice(1)}` : `BDAY:${born}`)
  return [...lines, 'END:VCARD'].map(fold).join('')
}

/** A name as a file is called. */
const fileName = (name: string): string => name.replace(/[\p{Cc}\\/:*?"<>|]/gu, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '') || 'contact'

/** Saves the people this device can read as one file, called after a single one. */
export async function saveContacts(people: readonly Person[]): Promise<void> {
  const cards = people.filter((p) => !Object.keys(p._e2ee?.raw ?? {}).length)
  const { saveFile } = await import('./saveFile')
  await saveFile(new Blob(cards.map(writeVcard), { type: 'text/vcard' }), `${people.length === 1 ? fileName(people[0].name) : 'people'}.vcf`)
}
