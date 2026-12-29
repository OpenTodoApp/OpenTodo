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

import { drawCode, drawKind, inertCss } from './drawCode'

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
    // A diagram's %%{init}%% line cannot bring its own CSS, theme or HTML labels.
    const { secure } = mermaid.initialize.mock.calls[0][0] as { secure: string[] }
    for (const key of ['securityLevel', 'themeCSS', 'themeVariables', 'htmlLabels', 'flowchart']) expect(secure).toContain(key)
  })

  it('fails on a diagram that does not parse', async () => {
    expect(await drawCode('diagram', 'broken')).toEqual({ ok: false })
  })
})

describe('what reaches the page', () => {
  it('keeps the drawing and drops active content a library let through', async () => {
    mermaid.render.mockResolvedValueOnce({
      svg: '<svg id="d"><style>#d .node{fill:red}</style><g class="node"><text>A</text></g>'
        + '<foreignObject><div><img src="x" onerror="alert(1)"></div></foreignObject>'
        + '<a href="javascript:alert(1)"><text>link</text></a><image href="https://example.com/t.png"/>'
        + '<script>alert(1)</script><g onclick="alert(1)"></g></svg>',
    })
    const d = await drawCode('diagram', 'flowchart LR; A --> B')
    expect(d.ok).toBe(true)
    if (!d.ok) return
    expect(d.html.startsWith('<svg id="d"')).toBe(true)
    for (const bad of ['<img', 'onerror', 'javascript:', '<script', 'onclick', '<image', 'example.com', '<a ']) expect(d.html).not.toContain(bad)
  })

  it('lets no CSS fetch anything', async () => {
    mermaid.render.mockResolvedValueOnce({
      svg: '<svg id="d"><style>@import url(/i.css); #d .a{fill:url(/x1)} #d .b{fill:url( "//evil.test/z" )} #d path{marker-end:url(#arrow)}</style>'
        + '<g style="fill:url(/x2);stroke:red" fill="url(/x3)"><path style="marker-end:url(#arrow)"/></g></svg>',
    })
    const d = await drawCode('diagram', 'stateDiagram-v2\nA --> B')
    expect(d.ok).toBe(true)
    if (!d.ok) return
    for (const bad of ['/x1', '/x2', '/x3', 'evil.test', '@import', 'i.css']) expect(d.html).not.toContain(bad)
  })

  // On the function: happy-dom drops most of an SVG, so the drawing would pass whatever the filter does.
  it('reads CSS as a browser does: escapes, an open end, a rule inside a rule', () => {
    expect(inertCss(String.raw`fill:\75rl(//evil.test)`)).toBe('fill:75rl(//evil.test)')
    expect(inertCss(String.raw`fill:u\72 l(//evil.test)`)).toBe('fill:u72 l(//evil.test)')
    expect(inertCss('fill:url("//evil.test')).toBe('fill:none')
    expect(inertCss('background:image-set("//evil.test" 1x')).toBe('background:none')
    expect(inertCss('@im@import x;port "//evil.test";')).toBe('@im port "//evil.test";')
    expect(inertCss('marker-end:url(#arrow);fill:url("#fade")')).toBe('marker-end:url(#arrow);fill:url("#fade")')
  })

  it('keeps KaTeX markup and its MathML', async () => {
    const d = await drawCode('math', '\\frac{a}{b}')
    expect(d.ok).toBe(true)
    if (d.ok) {
      expect(d.html).toContain('katex-display')
      expect(d.html).toContain('<math')
      expect(d.html).toContain('style="')
    }
  })
})
