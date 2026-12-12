// The clip format (OpenSpec change clip-to-note, D1, D2).
import { describe, expect, it } from 'vitest'
import { clipAddition, clipText, quoteOf } from './clipNote'

describe('a clip', () => {
  it('quotes every line, keeping blank lines inside the quote', () => {
    expect(quoteOf('one\n\ntwo  ')).toBe('> one\n>\n> two')
    expect(quoteOf('  ')).toBe('')
  })
  it('ends with the page as a link, named after the host without a title', () => {
    expect(clipText({ title: '', text: 'a', url: 'https://example.org/x' })).toBe('> a\n\n[example.org](https://example.org/x)')
    expect(clipText({ title: 'A [b]', text: '', url: 'https://example.org/x' })).toBe('[A b](https://example.org/x)')
    expect(clipText({ title: 'T', text: 'a', url: null })).toBe('> a')
  })
  it('drops the source line when it joins the page\'s note', () => {
    const p = { title: 'T', text: 'a', url: 'https://example.org/x' }
    expect(clipAddition(clipText(p), p)).toBe('> a')
    expect(clipAddition('> a, edited', p)).toBe('> a, edited')
  })
})
