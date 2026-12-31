// @vitest-environment happy-dom
// An empty next-action field's ↓ lists every open task (#3608).
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { useTickedSuggest } from './TickedSuggest'

;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

const items = Array.from({ length: 20 }, (_, i) => ({ id: `${i}`, title: `Task ${i}` }))

function Field({ enabled = true, list = items }: { enabled?: boolean; list?: typeof items } = {}) {
  const s = useTickedSuggest({ items: list, query: '', enabled, onPick: () => {}, kind: 'next' })
  return createElement('div', null, createElement('input', { onKeyDown: s.onKeyDown }), s.list)
}

let host = document.createElement('div')
let root = createRoot(host)
afterEach(async () => {
  await act(async () => root.unmount())
  host.remove()
  host = document.createElement('div')
  root = createRoot(host)
})

it('lists every open task on ArrowDown in an empty field', async () => {
  document.body.appendChild(host)
  await act(async () => root.render(<Field />))
  await act(async () => {
    host.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
  })
  expect(host.querySelectorAll('[role="option"]')).toHaveLength(items.length)
})

describe('next-action choices (#3837)', () => {
  it('lists the open tasks when the empty field gets focus, with none chosen', async () => {
    document.body.appendChild(host)
    await act(async () => root.render(<Field enabled={false} />))
    expect(host.querySelectorAll('[role="option"]')).toHaveLength(0)
    // Focus is what turns `enabled` on in the fields that use this hook.
    await act(async () => root.render(<Field enabled />))
    expect(host.querySelectorAll('[role="option"]')).toHaveLength(items.length)
    expect(host.querySelector('[aria-selected="true"]')).toBeNull()
  })

  it('wraps a long title instead of cutting it to one line', async () => {
    const long = [{ id: 'long', title: 'Book the venue for the spring workshop and confirm the catering numbers' }]
    document.body.appendChild(host)
    await act(async () => root.render(<Field list={long} />))
    await act(async () => {
      host.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    })
    const title = host.querySelector('[data-suggestion-title]')!
    expect(title.textContent).toBe(long[0].title)
    expect(title.className).toContain('break-words')
    expect(title.className).not.toContain('truncate')
  })
})
