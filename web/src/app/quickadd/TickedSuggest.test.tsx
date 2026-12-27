// @vitest-environment happy-dom
// An empty next-action field's ↓ lists every open task (#3608).
import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, it } from 'vitest'
import { useTickedSuggest } from './TickedSuggest'

;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true

const items = Array.from({ length: 20 }, (_, i) => ({ id: `${i}`, title: `Task ${i}` }))

function Field() {
  const s = useTickedSuggest({ items, query: '', enabled: true, onPick: () => {}, kind: 'next' })
  return createElement('div', null, createElement('input', { onKeyDown: s.onKeyDown }), s.list)
}

const host = document.createElement('div')
const root = createRoot(host)
afterEach(() => act(async () => root.unmount()))

it('lists every open task on ArrowDown in an empty field', async () => {
  document.body.appendChild(host)
  await act(async () => root.render(createElement(Field)))
  await act(async () => {
    host.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
  })
  expect(host.querySelectorAll('[role="option"]')).toHaveLength(items.length)
})
