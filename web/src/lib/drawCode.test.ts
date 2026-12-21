// @vitest-environment happy-dom
// Formulas and diagrams (OpenSpec change note-math-diagrams): which languages draw,
// KaTeX's real output and failure, and Mermaid called in strict mode.
import { describe, expect, it, vi } from 'vitest'

const mermaid = vi.hoisted(() => ({
  initialize: vi.fn(),
  parse: vi.fn(async (src: string) => !src.includes('broken')),
  render: vi.fn(async (_id: string, _src: string) => ({ svg: '<svg data-test="diagram"></svg>' })),
}))
vi.mock('mermaid', () => ({ default: mermaid }))
vi.mock('katex/dist/katex.min.css', () => ({}))

import { drawCode, drawKind } from './drawCode'

describe('drawKind', () => {
  it('draws math, latex, tex and mermaid, in any case, and nothing else', () => {
    expect(drawKind('math')).toBe('math')
    expect(drawKind('LaTeX')).toBe('math')
    expect(drawKind('tex')).toBe('math')
    expect(drawKind('mermaid')).toBe('diagram')
    expect(drawKind('bash')).toBeNull()
    expect(drawKind('')).toBeNull()
    expect(drawKind(undefined)).toBeNull()
  })
})

describe('drawing a formula', () => {
  it('returns KaTeX markup with MathML for screen readers', async () => {
    const d = await drawCode('math', 'a^2 + b^2 = c^2')
    expect(d.ok).toBe(true)
    if (d.ok) {
      expect(d.html).toContain('katex-display')
      expect(d.html).toContain('<math')
    }
  })

  it('fails on a formula that does not parse', async () => {
    expect(await drawCode('math', '\\frac{1}{')).toEqual({ ok: false })
  })

  it('never follows a link command', async () => {
    const d = await drawCode('math', '\\href{javascript:alert(1)}{x}')
    expect(d.ok && /href="javascript/.test(d.html)).toBe(false)
  })
})

describe('drawing a diagram', () => {
  it('renders with Mermaid in strict mode', async () => {
    const d = await drawCode('diagram', 'flowchart LR; A --> B')
    expect(d).toEqual({ ok: true, html: '<svg data-test="diagram"></svg>' })
    expect(mermaid.initialize).toHaveBeenCalledWith(expect.objectContaining({ startOnLoad: false, securityLevel: 'strict' }))
  })

  it('fails on a diagram that does not parse', async () => {
    expect(await drawCode('diagram', 'broken')).toEqual({ ok: false })
  })
})
