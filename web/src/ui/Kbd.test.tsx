// @vitest-environment happy-dom
// A tooltip's keys (keyboard-shortcuts): alternatives stay apart from sequences.
import { describe, expect, it } from 'vitest'
import { render } from './test-utils'
import { KeySequence } from './Kbd'

const caps = (el: Element) => [...el.querySelectorAll('kbd')].map((k) => k.textContent)

describe('KeySequence', () => {
  it('spells a sequence with "then"', async () => {
    const { container } = await render(<KeySequence keys="g t" />)
    expect(caps(container)).toEqual(['G', 'T'])
    expect(container.textContent).toContain('then')
  })

  it('shows alternatives as one keycap each with a slash, never as a sequence', async () => {
    const { container } = await render(<KeySequence keys="1 / 2 / 3 / 4" />)
    expect(caps(container)).toEqual(['1', '2', '3', '4'])
    expect(container.textContent).not.toContain('then')
    expect(container.textContent).toBe('1/2/3/4')
  })

  it('keeps chords whole among alternatives', async () => {
    const { container } = await render(<KeySequence keys="Alt+Up / Alt+Down" />)
    expect(caps(container)).toEqual(['Alt+Up', 'Alt+Down'])
  })
})
