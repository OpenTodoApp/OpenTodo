// Callouts (OpenSpec change note-callouts): which quotes are callouts, and their text.
import { describe, expect, it } from 'vitest'
import { calloutAt, calloutOfQuote } from './callout'
import { parseMarkdown } from './markdown'
import { parseMarkdown as parseModel, renderMarkdown } from './richtextMarkdown'

const quote = (src: string) => {
  const b = parseMarkdown(src)[0]
  if (b?.t !== 'quote') throw new Error('not a quote')
  return b.c
}

describe('callouts', () => {
  it('knows the five kinds, in any case', () => {
    expect(calloutAt('[!NOTE]')).toEqual({ kind: 'note', length: 7 })
    expect(calloutAt('[!warning] Mind the step')).toEqual({ kind: 'warning', length: 10 })
    expect(calloutAt('[!INFO]')).toBeNull()
    expect(calloutAt('Note: [!NOTE]')).toBeNull()
  })

  it('takes the marker off a rendered quote and keeps the rest', () => {
    const c = calloutOfQuote(quote('> [!TIP]\n> Measure twice.'))
    expect(c?.kind).toBe('tip')
    expect(JSON.stringify(c?.blocks)).toContain('Measure twice.')
    expect(JSON.stringify(c?.blocks)).not.toContain('[!TIP]')
    expect(calloutOfQuote(quote('> Just a quote'))).toBeNull()
  })

  it('keeps the marker unescaped when the note is written back as Markdown', () => {
    const src = '> [!WARNING]\n> The fitters come on Tuesday.'
    expect(renderMarkdown(parseModel(src))).toBe(src)
  })

  it('still escapes a bracket that would make a link', () => {
    expect(renderMarkdown(parseModel('\\[!NOTE](x)'))).toBe('\\[!NOTE](x)')
  })
})
