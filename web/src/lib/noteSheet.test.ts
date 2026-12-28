import { describe, expect, it } from 'vitest'
import { sheetOf } from './noteSheet'

describe('what a note shows as a sheet', () => {
  it('takes the first file apart and leaves the others out', () => {
    expect(sheetOf('Four days.\n\n![Cabins](attachment:a1)\n\nThen home.\n\n![Map](attachment:a2)'))
      .toEqual({ file: 'a1', body: 'Four days.\n\n\nThen home.', quote: false })
  })
  it('drops the line an untitled note is named by', () => {
    expect(sheetOf('Call Marta\n\nabout the ladder', true).body).toBe('about the ladder')
  })
  it('opens with a quote, not with a callout', () => {
    expect(sheetOf('> Attention is rare.').quote).toBe(true)
    expect(sheetOf('> [!TIP]\n> Pack light').quote).toBe(false)
  })
  it('reads another note as its link', () => {
    expect(sheetOf('![Packing](?note=n1)').body).toBe('[Packing](?note=n1)')
  })
  it('leaves out list lines with nothing on them', () => {
    expect(sheetOf('## Plan\n\n- [ ]\n- \n- [ ] Call Marta').body).toBe('## Plan\n\n- [ ] Call Marta')
  })
  it('cuts long text between lines', () => {
    const body = sheetOf(Array.from({ length: 100 }, (_, i) => `line ${i} of a long note`).join('\n')).body
    expect(body.length).toBeLessThan(1100)
    expect(body.endsWith('of a long note')).toBe(true)
  })
  it('closes code it cuts, keeps a whole drawing and leaves out one too long to keep', () => {
    expect(sheetOf(`\`\`\`js\n${'x = 1\n'.repeat(400)}\`\`\``).body.endsWith('\n```')).toBe(true)
    const drawing = `\`\`\`mermaid\ngraph TD\n${'A --> B\n'.repeat(200)}\`\`\``
    expect(sheetOf(drawing).body).toBe(drawing)
    expect(sheetOf(`Before\n\n\`\`\`mermaid\n${'A --> B\n'.repeat(900)}\`\`\``).body).toBe('Before')
  })
})
