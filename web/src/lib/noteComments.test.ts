// Passages of a note (OpenSpec change note-passage-comments, D3): a comment's
// passage is found again by its words and the text around them.
import { describe, expect, it } from 'vitest'
import { anchorIn, anchorOf, findAnchor, MAX_QUOTE } from './noteComments'

const text = 'Choose the counter top: oak or stone\nThe table is oak or stone too'

describe('note passage anchors', () => {
  it('keeps the words and a little text either side', () => {
    const from = text.indexOf('oak')
    expect(anchorIn(text, from, from + 12)).toEqual({ quote: 'oak or stone', before: 'Choose the counter top: ', after: '\nThe table is oak or sto' })
    expect(anchorIn('x'.repeat(900), 0, 900).quote).toHaveLength(MAX_QUOTE)
  })
  it('finds the commented occurrence, not the first one with the same words', () => {
    const second = text.lastIndexOf('oak or stone')
    const a = anchorIn(text, second, second + 12)
    expect(findAnchor(text, a)).toEqual({ from: second, to: second + 12 })
  })
  it('follows the words when the text around them changed, and gives up when they are gone', () => {
    const from = text.indexOf('oak')
    const a = anchorIn(text, from, from + 12)
    const edited = `New first line\n${text.replace('Choose the counter top', 'Pick a worktop')}`
    expect(edited.slice(findAnchor(edited, a)!.from, findAnchor(edited, a)!.to)).toBe('oak or stone')
    expect(findAnchor('granite only', a)).toBeNull()
  })
  it('reads a stored anchor, or none', () => {
    expect(anchorOf({ anchor: JSON.stringify({ quote: 'oak' }) })).toEqual({ quote: 'oak', before: '', after: '' })
    expect(anchorOf({ anchor: 'not json' })).toBeNull()
    expect(anchorOf({ anchor: null })).toBeNull()
  })
})
