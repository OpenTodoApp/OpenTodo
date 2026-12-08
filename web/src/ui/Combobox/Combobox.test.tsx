// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { useDatabase } from '../../lib/db'
import { recordPick } from '../../lib/pickRank'
import { flush, key, render, type, waitFor } from '../test-utils'
import { ComboboxPanel, PALETTE_LIST, windowEnd } from './Combobox'

type Item = { id: string; name: string; email?: string; path?: string[] }
const PEOPLE: Item[] = [
  { id: 'u1', name: 'Ada Lovelace' }, { id: 'u2', name: 'World news' }, { id: 'u3', name: 'Wolfgang' },
  { id: 'u4', name: 'Bob Okafor', email: 'bob@example.com' }, { id: 'u5', name: 'Work' },
]
const base = { getKey: (i: Item) => i.id, getLabel: (i: Item) => i.name, getSecondary: (i: Item) => i.email, label: 'Assign task' }
const input = (c: HTMLElement) => c.querySelector('input[role="combobox"]') as HTMLInputElement
const labels = (c: HTMLElement) => [...c.querySelectorAll('[role="option"]')].map((o) => o.textContent)

describe('ComboboxPanel', () => {
  it('keyboard picking: "wo", Down, Enter picks the second match and closes a single picker', async () => {
    useDatabase(`cb-${Date.now()}-1`)
    const onPick = vi.fn(), onClose = vi.fn()
    const { container, unmount } = await render(<ComboboxPanel {...base} source={PEOPLE} onPick={onPick} onClose={onClose} />)
    await type(input(container), 'wo')
    expect(labels(container)).toEqual(['World news', 'Wolfgang', 'Work']) // all word-prefix matches: source order
    await key(input(container), 'ArrowDown')
    expect(input(container).getAttribute('aria-activedescendant')).toBe(container.querySelectorAll('[role="option"]')[1].id)
    await key(input(container), 'Enter')
    await flush()
    expect(onPick).toHaveBeenCalledWith(PEOPLE[2])
    expect(onClose).toHaveBeenCalled()
    await unmount()
  })

  // composition-keys: arrows and Enter while an input method composes choose its candidate, not an option.
  it('neither moves nor picks while an input method is composing', async () => {
    useDatabase(`cb-${Date.now()}-ime`)
    const onPick = vi.fn()
    const { container, unmount } = await render(<ComboboxPanel {...base} source={PEOPLE} onPick={onPick} />)
    await type(input(container), 'wo')
    const before = input(container).getAttribute('aria-activedescendant')
    await key(input(container), 'ArrowDown', { isComposing: true })
    await key(input(container), 'Enter', { isComposing: true })
    await flush()
    expect(input(container).getAttribute('aria-activedescendant')).toBe(before)
    expect(onPick).not.toHaveBeenCalled()
    await key(input(container), 'Enter')
    await flush()
    expect(onPick).toHaveBeenCalledOnce()
    await unmount()
  })

  it('typing on narrows to the same options as typing the whole text at once (list-rendering-at-scale D6)', async () => {
    useDatabase(`cb-${Date.now()}-n`)
    const many: Item[] = [...PEOPLE, { id: 'u6', name: 'Ward roster', email: 'wo@x.org' }, { id: 'u7', name: 'Two words' }, { id: 'u8', name: 'Owl watch' }, { id: 'u9', name: 'W o r k' }]
    const stepwise = await render(<ComboboxPanel {...base} source={many} onPick={() => {}} />)
    const steps = ['w', 'wo', 'wor', 'work', 'wor', 'wo', 'wo r', 'wo rk', 'wrk', 'wrkx', 'wrk']
    for (const text of steps) {
      await type(input(stepwise.container), text)
      const once = await render(<ComboboxPanel {...base} source={many} onPick={() => {}} />)
      await type(input(once.container), text)
      expect(labels(stepwise.container), text).toEqual(labels(once.container))
      await once.unmount()
    }
    await stepwise.unmount()
  })

  it('a multiple picker clears the query and stays open', async () => {
    useDatabase(`cb-${Date.now()}-2`)
    const onPick = vi.fn(), onClose = vi.fn()
    const { container, unmount } = await render(<ComboboxPanel {...base} source={PEOPLE} multiple selected={['u4']} onPick={onPick} onClose={onClose} />)
    expect(container.querySelector('[aria-multiselectable="true"]')).not.toBeNull()
    await type(input(container), 'ada')
    await key(input(container), 'Enter')
    await flush()
    expect(onPick).toHaveBeenCalledWith(PEOPLE[0])
    expect(onClose).not.toHaveBeenCalled()
    expect(input(container).value).toBe('')
    await unmount()
  })

  it('announces the number of results after typing pauses', async () => {
    useDatabase(`cb-${Date.now()}-3`)
    const { container, unmount } = await render(<ComboboxPanel {...base} source={PEOPLE} onPick={() => {}} />)
    await type(input(container), 'wo')
    await waitFor(() => container.querySelector('[role="status"]')?.textContent !== '', 'the result count announced')
    expect(container.querySelector('[role="status"]')!.textContent).toBe('3 results available')
    await unmount()
  })

  it('ignores results that arrive for an outdated query', async () => {
    useDatabase(`cb-${Date.now()}-4`)
    const resolvers: Record<string, (v: { items: Item[] }) => void> = {}
    const source = (q: string) => new Promise<{ items: Item[] }>((r) => { resolvers[q] = r })
    const { container, unmount } = await render(<ComboboxPanel {...base} source={source} onPick={() => {}} />)
    await type(input(container), 'ab')
    await waitFor(() => 'ab' in resolvers, 'the search for ab')
    await type(input(container), 'abc')
    await waitFor(() => 'abc' in resolvers, 'the search for abc')
    resolvers.abc({ items: [{ id: 'c', name: 'abc result' }] })
    await flush()
    resolvers.ab?.({ items: [{ id: 'b', name: 'ab result' }] })
    await flush()
    expect(labels(container)).toEqual(['abc result'])
    await unmount()
  })

  it('offers "Create “query”" last when nothing matches exactly, and an empty state without creation', async () => {
    useDatabase(`cb-${Date.now()}-5`)
    const onCreate = vi.fn()
    const r1 = await render(<ComboboxPanel {...base} label="Labels" source={PEOPLE} onPick={() => {}} onCreate={onCreate} />)
    await type(input(r1.container), 'urgent')
    expect(labels(r1.container)).toEqual(['Create “urgent”'])
    await key(input(r1.container), 'Enter')
    await flush()
    expect(onCreate).toHaveBeenCalledWith('urgent')
    await r1.unmount()
    const r2 = await render(<ComboboxPanel {...base} source={PEOPLE} onPick={() => {}} />)
    await type(input(r2.container), 'zzzz')
    expect(r2.container.textContent).toContain('No matches')
    await r2.unmount()
  })

  it('lists recent picks first with an empty query, after pinned options', async () => {
    useDatabase(`cb-${Date.now()}-6`)
    await recordPick('assignee:p1', 'u4')
    const { container, unmount } = await render(
      <ComboboxPanel {...base} source={PEOPLE} pinned={['u5']} rankContext="assignee:p1" onPick={() => {}} />,
    )
    await waitFor(() => labels(container)[0] === 'Work', 'the ranked list')
    expect(labels(container).slice(0, 3)).toEqual(['Work', 'Bob Okaforbob@example.com', 'Ada Lovelace'])
    await unmount()
  })

  it('a short project tree lists each project once: no Recent group (issue #136)', async () => {
    useDatabase(`cb-${Date.now()}-9`)
    const tree: Item[] = ['RV', 'Gardening', 'Reno', 'Shopping'].map((name) => ({ id: name, name }))
    await recordPick('import.target', 'Reno')
    await recordPick('import.target', 'RV')
    const { container, unmount } = await render(
      <ComboboxPanel {...base} label="Project" source={tree} getPath={(i) => i.path ?? []} rankContext="import.target" onPick={() => {}} />,
    )
    await waitFor(() => labels(container)[0] === 'RV', 'the ranked list')
    expect(labels(container)).toEqual(['RV', 'Gardening', 'Reno', 'Shopping'])
    expect(container.textContent).not.toContain('Recent')
    await unmount()
  })

  it('a long project tree offers Recent on top and heads the full list "All"', async () => {
    useDatabase(`cb-${Date.now()}-10`)
    const tree: Item[] = Array.from({ length: 15 }, (_, i) => ({ id: `p${i}`, name: `Project ${i}` }))
    await recordPick('import.target', 'p7')
    const { container, unmount } = await render(
      <ComboboxPanel {...base} label="Project" source={tree} getPath={(i) => i.path ?? []} rankContext="import.target" onPick={() => {}} />,
    )
    await waitFor(() => container.querySelectorAll('li[role="presentation"]').length === 2, 'the Recent and All headings')
    const headings = [...container.querySelectorAll('li[role="presentation"]')].map((h) => h.textContent)
    expect(headings).toEqual(['Recent', 'All'])
    expect(labels(container)[0]).toBe('Project 7')
    expect(labels(container)).toHaveLength(16)
    await unmount()
  })

  it('shows a nested match with its path', async () => {
    useDatabase(`cb-${Date.now()}-7`)
    const tree: Item[] = [{ id: 'w', name: 'Work' }, { id: 'q', name: 'Q3 plan', path: ['Work'] }]
    const { container, unmount } = await render(<ComboboxPanel {...base} label="Project" source={tree} getPath={(i) => i.path ?? []} onPick={() => {}} />)
    await type(input(container), 'q3')
    expect(labels(container)).toEqual(['Q3 planWork'])
    await unmount()
  })

  it('a list drawn at its top sets no scroll position; one moved away is brought back (issue #1419)', async () => {
    // Setting scrollTop lays out the whole page: the Notes search paid for it on the key that opened its suggestions.
    useDatabase(`cb-${Date.now()}-s`)
    const writes: number[] = []
    let proto: object | null = HTMLUListElement.prototype
    while (proto && !Object.getOwnPropertyDescriptor(proto, 'scrollTop')) proto = Object.getPrototypeOf(proto)
    const desc = Object.getOwnPropertyDescriptor(proto!, 'scrollTop')!
    const spy = vi.spyOn(proto as HTMLElement, 'scrollTop', 'set').mockImplementation(function (this: HTMLElement, v: number) {
      if (this instanceof HTMLUListElement) writes.push(v)
      desc.set!.call(this, v)
    })
    try {
      const { container, unmount } = await render(<ComboboxPanel {...base} source={PEOPLE} onPick={() => {}} />)
      await type(input(container), 'wo')
      await type(input(container), 'w')
      expect(writes).toEqual([])
      await key(input(container), 'ArrowDown')
      await type(input(container), 'wo')
      expect(writes).toEqual([0])
      await unmount()
    } finally {
      spy.mockRestore()
    }
  })

  it('windows large sources: 10,000 options render fewer than 60 rows and keep the active option mounted', async () => {
    useDatabase(`cb-${Date.now()}-8`)
    const many: Item[] = Array.from({ length: 10_000 }, (_, i) => ({ id: `t${i}`, name: `Task ${i}` }))
    const { container, unmount } = await render(<ComboboxPanel {...base} label="Task" source={many} onPick={() => {}} />)
    const rows = () => container.querySelectorAll('[role="option"]')
    expect(rows().length).toBeLessThan(60)
    expect(rows()[0].getAttribute('aria-setsize')).toBe('10000')
    await key(input(container), 'ArrowUp') // wraps to the last option
    const activeId = input(container).getAttribute('aria-activedescendant')!
    const active = document.getElementById(activeId)!
    expect(active.getAttribute('aria-posinset')).toBe('10000')
    expect(rows().length).toBeLessThan(60)
    await unmount()
  })
})

describe('the palette list (GitHub issue: palette gap)', () => {
  it('fills the full-screen sheet below 640 px and keeps its cap from 640 px', () => {
    for (const c of ['max-sm:flex-1', 'max-sm:min-h-0', 'sm:max-h-[min(26rem,60vh)]']) expect(PALETTE_LIST).toContain(c)
    expect(PALETTE_LIST.split(' ')).not.toContain('max-h-[min(26rem,60vh)]')
  })

  it('a windowed list renders the rows of its measured height, not only of the default', () => {
    const rh = 44, count = 500
    expect(windowEnd(count, 0, 640, rh)).toBeGreaterThan(windowEnd(count, 0, 320, rh))
    expect(windowEnd(count, 0, 640, rh)).toBe(Math.ceil(640 / rh) + 8)
    expect(windowEnd(10, 0, 640, rh)).toBe(10)
  })
})
