import { describe, expect, it } from 'vitest'
import { decode, readVcards, VCARD_MAX_CARDS } from './vcard'

const crlf = (s: string) => s.replaceAll('\n', '\r\n')

describe('reading a vCard file', () => {
  it('reads an iPhone card: labels, folded lines, an address, no photo', () => {
    const [marta] = readVcards(crlf(`BEGIN:VCARD
VERSION:3.0
N:Bianchi;Marta;;;
FN:Marta Bianchi
NICKNAME:Marti
ORG:Acme\\, Inc.;Research;
TITLE:Chemist
item1.EMAIL;type=INTERNET:marta@example.org
item1.X-ABLabel:_$!<School>!$_
TEL;type=CELL;type=VOICE:+39 333 1234567
ADR;type=HOME:;;Via Roma 1;Torino;TO;10121;Italia
NOTE:Likes tea\\nand very long li
 nes that are folded
PHOTO;ENCODING=b;TYPE=JPEG:/9j/4AAQSkZJRgABAQ
 AAAQABAAD=
END:VCARD
`))
    expect(marta).toEqual({
      name: 'Marta Bianchi', nickname: 'Marti', about: 'Chemist, Acme, Inc., Research', remember: 'Likes tea\nand very long lines that are folded',
      ways: [
        { kind: 'email', label: 'School', value: 'marta@example.org' },
        { kind: 'phone', label: 'mobile', value: '+39 333 1234567' },
        { kind: 'address', label: 'home', value: 'Via Roma 1, 10121 Torino, TO, Italia' },
      ],
    })
  })

  it('reads versions 2.1 and 4.0', () => {
    const people = readVcards(`BEGIN:VCARD
VERSION:2.1
N;CHARSET=UTF-8;ENCODING=QUOTED-PRINTABLE:P=C3=A9rez;Jos=
=C3=A9;;;
TEL;HOME:12345678
END:VCARD
BEGIN:VCARD
VERSION:4.0
FN:Ada
TEL;VALUE=uri;TYPE="voice,work":tel:+44-20-5550-100
END:VCARD`)
    expect(people.map((p) => p.name)).toEqual(['José Pérez', 'Ada'])
    expect(people.map((p) => p.ways[0])).toEqual([{ kind: 'phone', label: 'home', value: '12345678' }, { kind: 'phone', label: 'work', value: '+44-20-5550-100' }])
  })

  it('names a card without a name by its company or address, and leaves out groups and empty cards', () => {
    const people = readVcards(`BEGIN:VCARD
FN:
ORG:Acme;
END:VCARD
BEGIN:VCARD
EMAIL:someone@example.org
END:VCARD
BEGIN:VCARD
FN:Family
X-ADDRESSBOOKSERVER-KIND:group
END:VCARD
BEGIN:VCARD
END:VCARD`)
    expect(people.map((p) => [p.name, p.about])).toEqual([['Acme', ''], ['someone@example.org', '']])
  })

  it('finds nobody in another file, and cuts a long name', () => {
    expect(readVcards('name,phone\nMarta,1')).toEqual([])
    expect(readVcards(`BEGIN:VCARD\nFN:${'x'.repeat(200)}\nEND:VCARD`)[0].name).toHaveLength(80)
  })

  it('reads a file that is not UTF-8', () => {
    expect(decode(new Uint8Array([0x4a, 0x6f, 0x73, 0xe9]))).toBe('José')
  })
})

describe('a hostile file', () => {
  it('reads very long quoted-printable and folded properties in linear time, and cuts what it keeps', () => {
    const soft = `NOTE;ENCODING=QUOTED-PRINTABLE:${'=C3=A8=\n'.repeat(300_000)}end`
    const folded = `TITLE:x${'\n yyyyyyyy'.repeat(300_000)}`
    const at = performance.now()
    const [who] = readVcards(`BEGIN:VCARD\nFN:Ada\nNICKNAME:${'n'.repeat(500)}\n${soft}\n${folded}\nEND:VCARD\n`)
    expect(performance.now() - at).toBeLessThan(5000)
    expect(who.name).toBe('Ada')
    expect([who.nickname.length, who.about.length, who.remember.length]).toEqual([80, 10_000, 10_000])
  })

  it('stops one person past the limit', () => {
    expect(readVcards('BEGIN:VCARD\nFN:Ada\nEND:VCARD\n'.repeat(VCARD_MAX_CARDS + 50))).toHaveLength(VCARD_MAX_CARDS + 1)
  })
})
