import { describe, expect, it } from 'vitest'
import { decode, readVcards, VCARD_MAX_CARDS } from './vcard'
import vectors from './vcard.vectors.json'

describe('reading a vCard file', () => {
  // internal/persons reads the same cases.
  it.each(vectors)('$name', ({ vcard, people }) => expect(readVcards(vcard)).toEqual(people))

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
