import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { Badge } from './Card'

describe('Badge', () => {
  it('keeps an icon beside the text, not inside the truncating span (#3352)', () => {
    const html = renderToStaticMarkup(<Badge hue="slate" icon="lock">encrypted</Badge>)
    expect(html).toMatch(/<svg[^>]*data-icon="lock"[^>]*>.*<\/svg><span class="truncate">encrypted<\/span>/)
  })
})
