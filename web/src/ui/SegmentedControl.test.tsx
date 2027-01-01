// @vitest-environment happy-dom
// Segmented control with icons and the name on the selected option only (OpenSpec
// change habits-space D1): every option stays named, the radio group and its arrows unchanged.
import { describe, expect, it } from 'vitest'
import { useState } from 'react'
import { act } from 'react'
import { click, key, render } from './test-utils'
import { SegmentedControl } from './SegmentedControl'

type Space = 'tasks' | 'notes' | 'habits'
const options = [
  { id: 'tasks' as const, label: 'Tasks', icon: 'list-checks' as const },
  { id: 'notes' as const, label: 'Notes', icon: 'notebook-pen' as const },
  { id: 'habits' as const, label: 'Habits', icon: 'leaf' as const },
]

function Harness({ initial = 'tasks' }: { initial?: Space }) {
  const [v, setV] = useState<Space>(initial)
  return <SegmentedControl label="Space" value={v} onChange={setV} options={options} labels="selected" />
}

const radios = () => [...document.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
const shownLabels = () => [...document.querySelectorAll('[data-segment-label]')].map((el) => el.textContent)

describe('SegmentedControl labels="selected"', () => {
  it('labels=selected names every option and shows the label on the selected one', async () => {
    await render(<Harness />)
    expect(radios().map((r) => r.getAttribute('aria-label'))).toEqual(['Tasks', 'Notes', 'Habits'])
    expect(radios().map((r) => r.getAttribute('data-tip'))).toEqual(['Tasks', 'Notes', 'Habits'])
    expect(radios().every((r) => r.querySelector('svg, .ui-icon'))).toBe(true)
    expect(shownLabels()).toEqual(['Tasks'])
    await click(radios()[2])
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true'])
    expect(shownLabels()).toEqual(['Habits'])
  })

  it('without room for the name every option is an icon of the same width, and widths never animate (#4238)', async () => {
    const proto = HTMLElement.prototype
    const saved = { client: Object.getOwnPropertyDescriptor(proto, 'clientWidth'), offset: Object.getOwnPropertyDescriptor(proto, 'offsetWidth') }
    Object.defineProperty(proto, 'clientWidth', { configurable: true, get: () => 100 })
    Object.defineProperty(proto, 'offsetWidth', { configurable: true, get: () => 60 })
    try {
      await render(<Harness />)
      expect(shownLabels()).toEqual([])
      for (const r of radios()) expect(r.className).toContain('flex-1')
      await click(radios()[1])
      expect(shownLabels()).toEqual([])
      for (const r of radios()) expect(r.className).toContain('flex-1')
      for (const r of radios()) expect(r.className).not.toContain('flex-grow')
    } finally {
      if (saved.client) Object.defineProperty(proto, 'clientWidth', saved.client); else delete (proto as { clientWidth?: number }).clientWidth
      if (saved.offset) Object.defineProperty(proto, 'offsetWidth', saved.offset); else delete (proto as { offsetWidth?: number }).offsetWidth
    }
  })

  it('arrows still move between options', async () => {
    await render(<Harness initial="notes" />)
    const group = document.querySelector('[role="radiogroup"]')!
    expect(radios().map((r) => r.tabIndex)).toEqual([-1, 0, -1])
    await key(radios()[1], 'ArrowRight')
    expect(document.activeElement).toBe(radios()[2])
    expect(radios()[2].getAttribute('aria-checked')).toBe('true')
    await key(radios()[2], 'ArrowRight')
    expect(radios()[0].getAttribute('aria-checked')).toBe('true')
    await key(group, 'End')
    expect(radios()[2].getAttribute('aria-checked')).toBe('true')
    expect(shownLabels()).toEqual(['Habits'])
  })

  it('names an option\'s keys in its tooltip (space-switch-keys D1)', async () => {
    await render(<SegmentedControl label="Space" value="tasks" onChange={() => {}} labels="selected"
      options={[{ ...options[0], shortcut: 'g Shift+V' }, { ...options[1], shortcut: 'g e' }]} />)
    await act(async () => { radios()[1].dispatchEvent(new FocusEvent('focusin', { bubbles: true })) })
    const tip = document.querySelector('[role="tooltip"]')
    expect(tip?.textContent).toContain('Notes')
    expect(tip?.querySelector('[data-key-sequence]')?.textContent).toMatch(/G.*E/)
  })
})
