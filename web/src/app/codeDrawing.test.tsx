// @vitest-environment happy-dom
// A formula in rendered Markdown (OpenSpec change note-math-diagrams): the drawing
// replaces the source, Copy copies the source, and a failure shows the source again.
import { describe, expect, it, vi } from 'vitest'
import { render, waitFor } from '../ui/test-utils'
import { CodeBlock } from './CodeBlock'

vi.mock('katex/dist/katex.min.css', () => ({}))

describe('a formula block in rendered Markdown', () => {
  it('shows the drawing in place of the source', async () => {
    const { container } = await render(<CodeBlock text={'a^2 + b^2 = c^2'} lang="math" />)
    await waitFor(() => !!container.querySelector('.katex-display'), 'the formula')
    expect(container.querySelector('pre')).toBeNull()
    expect(container.querySelector('[data-code-copy]')).not.toBeNull()
  })

  it('says it could not draw and shows the source', async () => {
    const { container } = await render(<CodeBlock text={'\\frac{1}{'} lang="math" />)
    await waitFor(() => !!container.querySelector('[data-drawing-failed]'), 'the failure line')
    expect(container.textContent).toContain('Could not draw this formula')
    expect(container.querySelector('pre')?.textContent).toBe('\\frac{1}{')
  })

  it('leaves ordinary code as code', async () => {
    const { container } = await render(<CodeBlock text="make dev" lang="bash" />)
    expect(container.querySelector('pre')?.textContent).toBe('make dev')
    expect(container.querySelector('.md-drawing')).toBeNull()
  })
})
