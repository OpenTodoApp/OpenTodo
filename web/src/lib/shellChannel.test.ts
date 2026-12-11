// @vitest-environment happy-dom
// The version 2 channel (bridge-contract task 3.2): discovery, envelope checks, coalesced
// pushes, idempotent intents, the limits and the version filter.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createShellChannel, MAX_MESSAGE, MAX_SUBSCRIPTIONS, openShellChannel, prune, resetShellChannel, type ViewProvider } from './shellChannel'
import type { ShellChannelMessage } from '../generated/bridge'

function harness(schema = 1) {
  const sent: ShellChannelMessage[] = []
  const frames: (() => void)[] = []
  let clock = 0
  const ch = createShellChannel({ schema, send: (json) => sent.push(JSON.parse(json) as ShellChannelMessage), later: (fn) => void frames.push(fn), now: () => clock })
  const frame = () => { const fs = frames.splice(0); for (const f of fs) f() }
  const req = (m: Record<string, unknown>) => ch.receive(JSON.stringify({ v: 2, ...m }))
  return { ch, sent, frame, req, tick: (ms: number) => { clock += ms } }
}

/** A provider whose value the test sets. */
function source(initial: Record<string, unknown>) {
  const emits = new Set<(d: Record<string, unknown>) => void>()
  let value = initial
  const provider: ViewProvider = (emit) => { emits.add(emit); emit(value); return () => void emits.delete(emit) }
  return { provider, set: (v: Record<string, unknown>) => { value = v; for (const e of emits) e(v) }, get listeners() { return emits.size } }
}
const counts = (today: number) => ({ inbox: 1, today, locked: false })

afterEach(() => {
  resetShellChannel()
  delete window.opentodoShellChannel
  delete window.webkit
})

describe('shell channel', () => {
  it('opens only in a shell with surfaces, a schema and a channel port', () => {
    const port = { postMessage: vi.fn(), onmessage: null }
    window.opentodoShellChannel = port
    expect(openShellChannel(null)).toBeNull()
    expect(openShellChannel({ capabilities: ['widgets'], schema: 1 })).toBeNull()
    expect(openShellChannel({ capabilities: ['surfaces'] })).toBeNull()
    delete window.opentodoShellChannel
    expect(openShellChannel({ capabilities: ['surfaces'], schema: 1 })).toBeNull()
    window.opentodoShellChannel = port
    const ch = openShellChannel({ capabilities: ['surfaces'], schema: 1 })!
    expect(ch).not.toBeNull()
    expect(openShellChannel({ capabilities: ['surfaces'], schema: 1 })).toBe(ch)
    // Android replies arrive on the port, iOS calls the page's receiver: both reach the channel.
    ;(port as { onmessage: ((e: { data: string }) => void) | null }).onmessage!({ data: JSON.stringify({ v: 2, id: 'q', kind: 'query', name: 'agenda' }) })
    window.__opentodoChannel!.receive(JSON.stringify({ v: 2, id: 'r', kind: 'query', name: 'agenda' }))
    expect(port.postMessage.mock.calls.map(([j]) => (JSON.parse(j as string) as ShellChannelMessage).id)).toEqual(['q', 'r'])
  })

  it('uses the iOS message handler when there is no Android port', () => {
    const postMessage = vi.fn()
    window.webkit = { messageHandlers: { opentodoChannel: { postMessage } } }
    const ch = openShellChannel({ capabilities: ['surfaces'], schema: 1 })!
    ch.event('ready')
    expect(JSON.parse(postMessage.mock.calls[0][0] as string)).toMatchObject({ v: 2, kind: 'event', name: 'ready' })
  })

  it('answers an invalid request invalid and drops what it cannot answer', () => {
    const { ch, sent, req } = harness()
    req({ id: 'a', kind: 'query', name: 'agenda' })
    req({ id: 'b', kind: 'query', name: 'counts', seq: 'x' })
    ch.receive('not json')
    ch.receive(JSON.stringify({ v: 2, kind: 'query', name: 'counts' }))
    ch.receive(JSON.stringify({ v: 1, id: 'c', kind: 'query', name: 'counts' }))
    req({ id: 'd', kind: 'push', name: 'counts', data: {} })
    ch.receive('x'.repeat(MAX_MESSAGE + 1))
    expect(sent.map((m) => [m.id, m.error?.code])).toEqual([['a', 'invalid'], ['b', 'invalid']])
    expect(ch.dropped).toEqual({ size: 1, json: 1, invalid: 2, kind: 1, version: 1 })
  })

  it('answers a subscription, then sends at most one push per frame and none without a change', () => {
    const { ch, sent, frame, req } = harness()
    const src = source(counts(0))
    ch.view('counts', src.provider)
    req({ id: 's', kind: 'subscribe', name: 'counts' })
    expect(sent).toEqual([{ v: 2, id: 's', kind: 'answer', seq: 0, data: counts(0) }])
    for (let i = 1; i <= 300; i++) src.set(counts(i))
    frame()
    expect(sent.slice(1)).toEqual([{ v: 2, id: 's', kind: 'push', name: 'counts', seq: 1, data: counts(300) }])
    src.set(counts(300))
    frame()
    expect(sent).toHaveLength(2)
    req({ id: 's', kind: 'unsubscribe' })
    expect(src.listeners).toBe(0)
    src.set(counts(1))
    frame()
    expect(sent).toHaveLength(2)
  })

  it('starts a subscription over when the shell sends its id again (its resend on every `ready`)', () => {
    const { ch, sent, frame, req } = harness()
    const src = source(counts(0))
    ch.view('counts', src.provider)
    req({ id: 's', kind: 'subscribe', name: 'counts' })
    src.set(counts(1))
    req({ id: 's', kind: 'subscribe', name: 'counts' })
    frame()
    // The first answer, then the same subscription answered afresh: no error, no stale push.
    expect(sent).toEqual([{ v: 2, id: 's', kind: 'answer', seq: 0, data: counts(0) }, { v: 2, id: 's', kind: 'answer', seq: 0, data: counts(1) }])
    expect(src.listeners).toBe(1)
    expect(ch.subscriptions).toBe(1)
  })

  it('answers a query once and stops its provider', () => {
    const { ch, sent, req } = harness()
    const src = source(counts(2))
    ch.view('counts', src.provider)
    req({ id: 'q', kind: 'query', name: 'counts' })
    expect(sent).toEqual([{ v: 2, id: 'q', kind: 'answer', data: counts(2) }])
    expect(src.listeners).toBe(0)
    expect(ch.subscriptions).toBe(0)
  })

  it(`refuses subscription ${MAX_SUBSCRIPTIONS + 1} with limit`, () => {
    const { ch, sent, req } = harness()
    ch.view('counts', source(counts(0)).provider)
    for (let i = 0; i <= MAX_SUBSCRIPTIONS; i++) req({ id: `s${i}`, kind: 'subscribe', name: 'counts' })
    expect(ch.subscriptions).toBe(MAX_SUBSCRIPTIONS)
    expect(sent.at(-1)).toMatchObject({ id: `s${MAX_SUBSCRIPTIONS}`, kind: 'answer', error: { code: 'limit' } })
  })

  it('never hands the shell a view that breaks the contract', () => {
    const { ch, sent, req } = harness()
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    ch.view('counts', (emit) => { emit({ inbox: 'many' }); return () => {} })
    req({ id: 'q', kind: 'query', name: 'counts' })
    expect(sent).toEqual([expect.objectContaining({ id: 'q', error: expect.objectContaining({ code: 'invalid' }) })])
    expect(err).toHaveBeenCalled()
  })

  it('applies a repeated intent once and answers it with the first answer', async () => {
    const { ch, sent, req, tick } = harness()
    const handler = vi.fn(async () => ({ status: 'applied' as const, undo: 'u1', message: 'Completed' }))
    // An intent the contract does not name is invalid, even with a handler.
    ch.intent('complete', handler)
    req({ id: 'i', kind: 'intent', name: 'complete', args: { id: 't' } })
    await Promise.resolve()
    expect(sent.at(-1)).toMatchObject({ id: 'i', error: { code: 'invalid' } })
    expect(handler).not.toHaveBeenCalled()
    // A named one: stand in for the first intent of a later task.
    const { CHANNEL } = await import('../generated/bridgeSchema')
    CHANNEL.intents.complete = { since: 1 }
    try {
      req({ id: 'j', kind: 'intent', name: 'complete' })
      req({ id: 'j', kind: 'intent', name: 'complete' })
      await vi.waitFor(() => expect(sent.filter((m) => m.id === 'j')).toHaveLength(2))
      expect(handler).toHaveBeenCalledTimes(1)
      expect(sent.filter((m) => m.id === 'j').map((m) => m.data)).toEqual([{ status: 'applied', undo: 'u1', message: 'Completed' }, { status: 'applied', undo: 'u1', message: 'Completed' }])
      // After ten minutes the id is forgotten.
      tick(10 * 60_000 + 1)
      req({ id: 'j', kind: 'intent', name: 'complete' })
      await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(2))
    } finally {
      delete CHANNEL.intents.complete
    }
  })

  it('sends page events, ignores unknown ones, and hands shell events to listeners', () => {
    const { ch, sent, req } = harness()
    ch.event('navigated', { route: '/today', title: 'Today', canGoBack: false })
    ch.event('ready')
    expect(sent.map((m) => [m.kind, m.name, m.data])).toEqual([['event', 'navigated', { route: '/today', title: 'Today', canGoBack: false }], ['event', 'ready', undefined]])
    const hidden = vi.fn()
    ch.on('hidden', hidden)
    req({ id: 'e1', kind: 'event', name: 'hidden' })
    req({ id: 'e2', kind: 'event', name: 'teleported' })
    req({ id: 'e3', kind: 'event', name: 'ready' })
    expect(hidden).toHaveBeenCalledTimes(1)
    expect(sent).toHaveLength(2)
  })

  it('sends a shell of an older schema nothing newer than it reads', () => {
    const { ch, sent, req } = harness(0)
    ch.view('counts', source(counts(1)).provider)
    req({ id: 'q', kind: 'query', name: 'counts' })
    ch.event('ready')
    expect(sent).toEqual([expect.objectContaining({ id: 'q', error: expect.objectContaining({ code: 'invalid' }) })])
    // A field whose definition is newer than the shell's schema is left out.
    expect(prune('ShellCounts', { inbox: 1, today: 2, locked: false, nextTimedToday: { id: 't', time: '09:00' } }, 0)).toEqual({ inbox: 1, today: 2, locked: false })
    expect(prune('ShellCounts', { inbox: 1, today: 2, locked: false, nextTimedToday: { id: 't', time: '09:00' } }, 1)).toEqual({ inbox: 1, today: 2, locked: false, nextTimedToday: { id: 't', time: '09:00' } })
  })
})
