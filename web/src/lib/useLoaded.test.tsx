// @vitest-environment happy-dom
import { act } from 'react'
import { describe, expect, it } from 'vitest'
import { render } from '../ui/test-utils'
import { useLoaded, type Loaded, type LoadedOptions } from './useLoaded'

/** A load the test answers by hand, one call at a time. */
function deferred() {
  const calls: { arg: string; signal: AbortSignal; resolve: (v: string) => void; reject: (e: unknown) => void }[] = []
  const load = (arg: string) => (signal: AbortSignal) => new Promise<string>((resolve, reject) => { calls.push({ arg, signal, resolve, reject }) })
  return { calls, load }
}

async function mount(load: (arg: string) => (signal: AbortSignal) => Promise<string>, arg: string, options: Omit<LoadedOptions<string>, 'initial'> = {}) {
  const box: { current: Loaded<string> | null } = { current: null }
  function Probe({ arg, when }: { arg: string; when?: boolean }) {
    box.current = useLoaded((signal) => load(arg)(signal), [arg], { initial: 'none', ...options, ...(when === undefined ? {} : { when }) })
    return null
  }
  const r = await render(<Probe arg={arg} />)
  return { get: () => box.current!, rerender: (next: string, when?: boolean) => r.rerender(<Probe arg={next} when={when} />), unmount: r.unmount }
}

describe('useLoaded', () => {
  it('loads on mount and shows the answer', async () => {
    const d = deferred()
    const h = await mount(d.load, 'a')
    expect(h.get()).toMatchObject({ data: 'none', loading: true, error: null })
    await act(async () => d.calls[0].resolve('A'))
    expect(h.get()).toMatchObject({ data: 'A', loading: false, error: null })
  })

  it('ignores a stale answer after deps change, and aborts it', async () => {
    const d = deferred()
    const h = await mount(d.load, 'a')
    await h.rerender('b')
    expect(d.calls.map((c) => c.arg)).toEqual(['a', 'b'])
    expect(d.calls[0].signal.aborted).toBe(true)
    await act(async () => d.calls[1].resolve('B'))
    await act(async () => d.calls[0].resolve('A'))
    expect(h.get().data).toBe('B')
  })

  it('keeps the last answer while the next loads, unless reset', async () => {
    const kept = deferred()
    const h = await mount(kept.load, 'a')
    await act(async () => kept.calls[0].resolve('A'))
    await h.rerender('b')
    expect(h.get()).toMatchObject({ data: 'A', loading: true })

    const cleared = deferred()
    const r = await mount(cleared.load, 'a', { reset: true })
    await act(async () => cleared.calls[0].resolve('A'))
    await r.rerender('b')
    expect(r.get()).toMatchObject({ data: 'none', loading: true })
  })

  it('ignores a late answer after unmount', async () => {
    const d = deferred()
    const h = await mount(d.load, 'a')
    const before = h.get()
    await h.unmount()
    expect(d.calls[0].signal.aborted).toBe(true)
    await act(async () => d.calls[0].resolve('A'))
    expect(h.get()).toBe(before)
  })

  it('reports a failure, then reload succeeds and clears it', async () => {
    const d = deferred()
    const h = await mount(d.load, 'a')
    const boom = new Error('boom')
    await act(async () => d.calls[0].reject(boom))
    expect(h.get()).toMatchObject({ data: 'none', loading: false, error: boom })
    await act(async () => h.get().reload())
    expect(d.calls).toHaveLength(2)
    expect(h.get()).toMatchObject({ loading: true, error: boom })
    await act(async () => d.calls[1].resolve('A'))
    expect(h.get()).toMatchObject({ data: 'A', loading: false, error: null })
  })

  it('loads nothing while when is false, and keeps the data', async () => {
    const d = deferred()
    const h = await mount(d.load, 'a')
    await act(async () => d.calls[0].resolve('A'))
    await h.rerender('a', false)
    expect(h.get()).toMatchObject({ data: 'A', loading: false })
    await h.rerender('b', false)
    expect(d.calls).toHaveLength(1)
    await h.rerender('b', true)
    expect(d.calls.map((c) => c.arg)).toEqual(['a', 'b'])
  })

  it('setData replaces the data', async () => {
    const d = deferred()
    const h = await mount(d.load, 'a')
    await act(async () => d.calls[0].resolve('A'))
    await act(async () => h.get().setData((v) => v + '!'))
    expect(h.get().data).toBe('A!')
  })
})
