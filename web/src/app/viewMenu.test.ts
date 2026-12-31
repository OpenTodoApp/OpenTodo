// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import type { View } from '../lib/types'
import { viewMenuGroups } from './ViewsView'

const view = (id: string, pinned = false): View => ({ id, name: id.toUpperCase(), kind: 'list', query: 'p1', panels: [], pinned, position: 1, created_at: 0, deleted_at: null, _clock: {} } as unknown as View)
const noop = { rename: () => {}, move: () => {}, pin: () => {}, startView: () => {}, remove: () => {} }
const flat = (g: ReturnType<typeof viewMenuGroups>) => g.flatMap((x) => x.items)

describe('view menu groups (labels-and-menus 2.1)', () => {
  it('orders rename and pin, the moves, then its own items, and delete last (menus-one-order)', () => {
    const v = view('a')
    expect(flat(viewMenuGroups(v, [v, view('b')], false, noop)).map((i) => i.id)).toEqual(['rename', 'pin', 'down', 'start', 'delete'])
    expect(flat(viewMenuGroups(v, [v], false, noop)).at(-1)).toMatchObject({ kind: 'confirm', tone: 'danger' })
  })

  it('names the pin by its state with the pin icon (menus-one-order), and checks the start view', () => {
    const v = view('a', true)
    const items = flat(viewMenuGroups(v, [v], true, noop))
    expect(items.find((i) => i.id === 'pin')).toMatchObject({ kind: 'action', label: 'Unpin from sidebar', icon: 'pin' })
    expect(flat(viewMenuGroups(view('b'), [view('b')], false, noop)).find((i) => i.id === 'pin')).toMatchObject({ kind: 'action', label: 'Pin to sidebar', icon: 'pin' })
    expect(items.find((i) => i.id === 'start')).toMatchObject({ kind: 'check', checked: true, disabled: true })
  })

  it('offers only the moves that can happen, never a disabled one', () => {
    const a = view('a'), b = view('b'), c = view('c')
    const first = flat(viewMenuGroups(a, [a, b, c], false, noop))
    expect(first.find((i) => i.id === 'up')).toBeUndefined()
    expect(first.find((i) => i.id === 'down')).toBeDefined()
    const last = flat(viewMenuGroups(c, [a, b, c], false, noop))
    expect(last.find((i) => i.id === 'down')).toBeUndefined()
    expect(flat(viewMenuGroups(b, [a, b, c], false, noop)).filter((i) => i.id === 'up' || i.id === 'down')).toHaveLength(2)
  })

  it('confirms deletion and says tasks are not affected', () => {
    const v = view('a')
    const del = flat(viewMenuGroups(v, [v], false, noop)).find((i) => i.id === 'delete')
    expect(del?.kind).toBe('confirm')
    if (del?.kind === 'confirm') expect(String(del.confirm.body)).toContain('Your tasks are not affected')
  })
})

it('only suggests saved list views for an Android notification', () => {
  const calls: string[] = []
  window.opentodoShell = { bridge: 1, schema: 6, platform: 'android', app: '1.34.0', capabilities: ['pinned-list'], pinList: (json) => calls.push(json) }
  try {
    const v = view('reading')
    const item = (v: View) => flat(viewMenuGroups(v, [v], false, noop)).find((i) => i.id === 'pin-list')
    expect(item({ ...v, kind: 'dashboard' })).toBeUndefined()
    const action = item(v)
    if (action?.kind === 'action') action.onSelect()
    expect(calls).toEqual(['{"list":"view:reading"}'])
  } finally { delete window.opentodoShell }
})
