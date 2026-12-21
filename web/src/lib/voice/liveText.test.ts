// The words of a voice note (voice-notes-live-text D1, D2): paragraphs at pauses
// and after Pause, and the title from the first sentence.
import { describe, expect, it } from 'vitest'
import { createParagraphs, titleFrom } from './liveText'

describe('createParagraphs', () => {
  it('starts a paragraph after a pause of two seconds', () => {
    const p = createParagraphs()
    p.push('call the tiler', 1000)
    p.push('call the tiler about the grout', 2500)
    p.push('call the tiler about the grout then the plumber', 6000)
    expect(p.paragraphs()).toEqual(['call the tiler about the grout', 'then the plumber'])
  })

  it('starts a paragraph after Pause, in a new session', () => {
    const p = createParagraphs()
    p.push('first thought', 1000)
    p.newSession()
    p.push('second', 1500)
    p.push('second thought', 1800)
    expect(p.paragraphs()).toEqual(['first thought', 'second thought'])
  })

  it('ignores a repeat of what it already has', () => {
    const p = createParagraphs()
    p.push('hello', 100)
    p.push('hello', 5000)
    expect(p.paragraphs()).toEqual(['hello'])
  })
})

describe('titleFrom', () => {
  it('takes the first sentence without its full stop', () => {
    expect(titleFrom('Ask about the tiles. Matte, not glossy.')).toBe('Ask about the tiles')
    expect(titleFrom('Is it Tuesday? Then the market.')).toBe('Is it Tuesday?')
  })
  it('cuts a long sentence at a word', () => {
    const t = titleFrom('we should really think about moving the whole kitchen to the other side of the house before winter')
    expect(t.length).toBeLessThanOrEqual(61)
    expect(t.endsWith('…')).toBe(true)
    expect(t).toBe('we should really think about moving the whole kitchen to…')
  })
  it('is empty without words', () => {
    expect(titleFrom('  ')).toBe('')
  })
})
