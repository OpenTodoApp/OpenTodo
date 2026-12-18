import { describe, expect, it } from 'vitest'
import { labelMark, lineOf, lineWords, markLine, noteLines, plainLine } from './blockRef'
import { lineCandidates } from './linkPicker'
import { parseMarkdown } from './markdown'
import { embedPart } from './noteSection'
import { modelToPm, pmToModel } from './richtextEditor'
import { parseMarkdown as parseModel, renderMarkdown } from './richtextMarkdown'
import type { Note } from './types'

const NOTE = '# Team meeting\nWe ship on **Friday** ^k3f9a2\nand not before.\n\n- [ ] Call Anna ^abc123\n- Order taps\n\n```\nnot a line ^zzzzzz\n```\n> quoted'

describe('lines of a note (note-block-refs D1)', () => {
  it('lists paragraphs and list items outside code, with their marks', () => {
    expect(noteLines(NOTE).map((l) => [l.at, l.text, l.mark])).toEqual([
      [2, 'We ship on **Friday** ^k3f9a2\nand not before.', null],
      [4, 'Call Anna', 'abc123'],
      [5, 'Order taps', null],
    ])
  })

  it('finds a line by its mark only at the end of its paragraph', () => {
    expect(lineOf(NOTE, 'abc123')?.source).toBe('- [ ] Call Anna ^abc123')
    expect(lineOf(NOTE, 'k3f9a2')).toBeNull()
    expect(lineOf(NOTE, 'zzzzzz')).toBeNull()
  })

  it('writes a new mark at the end of the line, and keeps one already there', () => {
    const order = noteLines(NOTE)[2]
    const marked = markLine(NOTE, order, () => 0)!
    expect(marked.mark).toBe('aaaaaa')
    expect(marked.markdown.split('\n')[5]).toBe('- Order taps ^aaaaaa')
    expect(markLine(NOTE, noteLines(NOTE)[1])).toEqual({ markdown: NOTE, mark: 'abc123' })
  })

  it('finds the line again when lines moved, and gives up when it is gone', () => {
    const order = noteLines(NOTE)[2]
    expect(markLine(`New first line\n\n${NOTE}`, order, () => 0)?.markdown).toContain('- Order taps ^aaaaaa')
    expect(markLine('nothing here', order)).toBeNull()
  })

  it('reads the words of a line and the mark of a label', () => {
    expect(plainLine('We ship on **Friday**, see [Plan#^abc123](?note=n1)')).toBe('We ship on Friday, see Plan')
    expect(lineWords('One two three four five six seven eight nine ten eleven', 20)).toBe('One two three four…')
    expect(labelMark('Team meeting#^abc123')).toBe('abc123')
    expect(labelMark('C# notes')).toBeNull()
  })
})

describe('references to a line (note-block-refs D3, D4, D5)', () => {
  it('embeds one line by its mark', () => {
    expect(embedPart('Team meeting#^abc123', NOTE)).toEqual({ section: '^abc123', text: '- [ ] Call Anna ^abc123' })
  })

  it('hides the mark and reads the link to a line in rendered Markdown', () => {
    const blocks = parseMarkdown('Call Anna ^abc123\n\nSee [Team meeting#^abc123](?note=n1)')
    expect(blocks[0]).toEqual({ t: 'p', c: [{ t: 'text', v: 'Call Anna' }] })
    expect(blocks[1]).toMatchObject({ t: 'p', c: [{ t: 'text', v: 'See ' }, { t: 'ref', kind: 'note', id: 'n1', line: 'abc123', c: [{ t: 'text', v: 'Team meeting' }] }] })
  })

  it('keeps the mark and the link through the editor', () => {
    const md = 'Call Anna ^abc123\n\n[Team meeting#^abc123](?note=n1) and\n\n![Team meeting#^abc123](?note=n1)'
    expect(renderMarkdown(pmToModel(modelToPm(parseModel(md))))).toBe(md)
  })

  it('offers lines of other notes once three letters are typed', () => {
    const note = (id: string, title: string, description: string) => ({ id, title, description, project_id: null, created_at: 1 }) as unknown as Note
    const input = { notes: [note('n1', 'Team meeting', NOTE), note('n2', 'Self', 'Call Anna too')], scope: null, self: 'note:n2', untitled: 'Untitled' }
    expect(lineCandidates('an', input)).toEqual([])
    const rows = lineCandidates('call ann', input)
    expect(rows).toEqual([{ kind: 'note', id: 'n1', title: 'Call Anna', secondary: 'Team meeting', done: false, line: { at: 4, source: '- [ ] Call Anna ^abc123', task: true } }])
  })
})

describe('note search text (note-block-refs D5)', () => {
  it('drops marks from snippets', async () => {
    const { stripMarkdown } = await import('./noteSearch')
    expect(stripMarkdown('- [ ] Book the fitters ^f1t7rs\n\nNext: [Kitchen plan#^f1t7rs](?note=n1).')).toBe('Book the fitters Next: Kitchen plan.')
  })
})
