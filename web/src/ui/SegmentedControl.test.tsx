// @vitest-environment happy-dom
// Segmented control with icons and the name on the selected option only (OpenSpec
// change habits-space D1): every option stays named, the radio group and its arrows unchanged.
import { describe, expect, it } from 'vitest'
import { useState } from 'react'
import { click, key, render } from './test-utils'
import { SegmentedControl } from './SegmentedControl'

type Space = 'tasks' | 'notes' | 'habits'
const options = [
  { value: 'tasks' as const, label: 'Tasks', icon: 'list-checks' as const },
  { value: 'notes' as const, label: 'Notes', icon: 'notebook-pen' as const },
  { value: 'habits' as const, label: 'Habits', icon: 'leaf' as const },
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
})

// design-system-consolidation D5: the display panel's choices and every former copy use this component.
describe('SegmentedControl layout="stacked" and optionAttr', () => {
  function Stacked() {
    const [v, setV] = useState<Space>('tasks')
    return <SegmentedControl label="Layout" value={v} onChange={setV} options={options} layout="stacked" optionAttr="layout" />
  }

  it('shows each icon over its word, marks each option with the hook, and moves by arrows', async () => {
    await render(<Stacked />)
    expect(radios().map((r) => r.getAttribute('data-layout'))).toEqual(['tasks', 'notes', 'habits'])
    expect(radios().every((r) => r.className.includes('flex-col') && r.querySelector('svg, .ui-icon'))).toBe(true)
    expect(radios().map((r) => r.textContent)).toEqual(['Tasks', 'Notes', 'Habits'])
    await key(radios()[0], 'ArrowRight')
    expect(radios().map((r) => r.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false'])
    expect(document.activeElement).toBe(radios()[1])
  })
})
