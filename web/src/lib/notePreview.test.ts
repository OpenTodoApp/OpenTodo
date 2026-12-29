import { describe, expect, it } from 'vitest'
import { stripMarkdown } from './noteSearch'
import { withoutDrawn } from './notePreview'

const previewOf = (md: string) => stripMarkdown(withoutDrawn(md))

describe('previewOf (notes-atlas D5)', () => {
  it('leaves out formulas and diagrams, keeps the words around them', () => {
    const md = '## Budget\n\n```math\n\\text{total} = 4 \\times 1250\n```\n\nSee the plan.\n\n~~~mermaid\ngraph TD; A-->B\n~~~\n\nDone $$x^2$$ here.'
    expect(previewOf(md)).toBe('Budget See the plan. Done here.')
  })
  it('keeps other code and plain notes as stripMarkdown has them', () => {
    expect(previewOf('```js\nlet a = 1\n```')).toContain('let a = 1')
    expect(previewOf('- [ ] Pick the worktop')).toBe('Pick the worktop')
  })
  it('drops an unclosed formula fence to the end', () => {
    expect(previewOf('Intro\n\n```math\n\\frac{1}{2}')).toBe('Intro')
  })
})
