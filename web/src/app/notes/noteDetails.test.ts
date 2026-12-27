import { describe, expect, it } from 'vitest'
import { headingsOf, wordsIn } from './NoteDetails'

describe('note details (notes-studio D3)', () => {
  it('lists headings of levels 1 to 3, not inside code', () => {
    expect(headingsOf('# Plan\ntext\n## **Budget**\n```\n# not a heading\n```\n#### deep\n### Next steps')).toEqual([
      { level: 1, text: 'Plan' }, { level: 2, text: 'Budget' }, { level: 3, text: 'Next steps' },
    ])
  })
  it('counts words without marks or link addresses', () => {
    expect(wordsIn('## Agenda\n- [ ] Pick the **worktop**\nSee [Budget 2027](?note=abc).')).toBe(7)
  })
})
