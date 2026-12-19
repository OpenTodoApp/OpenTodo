import { describe, expect, it } from 'vitest'
import { embedPart, headingsOf, sectionOf } from './noteSection'

const NOTE = '# Kitchen\nIntro\n## Budget\n4 × 1250\n### Taps\nTwo\n## Order\nMeasure\n```\n## not a heading\n```'

describe('note sections (note-embeds D2)', () => {
  it('lists the headings outside code', () => {
    expect(headingsOf(NOTE).map((h) => h.text)).toEqual(['Kitchen', 'Budget', 'Taps', 'Order'])
  })

  it('takes a section up to the next heading of its level or higher', () => {
    expect(sectionOf(NOTE, 'budget')).toBe('## Budget\n4 × 1250\n### Taps\nTwo')
    expect(sectionOf(NOTE, 'Taps')).toBe('### Taps\nTwo')
    expect(sectionOf(NOTE, 'Missing')).toBeNull()
  })

  it('reads the label: a known heading after # is a section, anything else is the whole note', () => {
    expect(embedPart('Kitchen#Order', NOTE).section).toBe('Order')
    expect(embedPart('C# notes', NOTE)).toEqual({ section: null, text: NOTE })
    expect(embedPart('Kitchen', NOTE).section).toBeNull()
  })
})
