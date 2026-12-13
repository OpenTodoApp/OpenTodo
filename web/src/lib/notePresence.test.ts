// @vitest-environment happy-dom
// Presence in a note (OpenSpec change notes-presence): joining, throttled caret
// moves, heartbeats, leaving, live events, and finding a caret in changed text.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRESENCE_EVENT, joinNote, locateCaret, presenceNow, type PresentClient } from './notePresence'

const tell = (data: string) => dispatchEvent(new CustomEvent(PRESENCE_EVENT, { detail: data }))

type Call = { method: string; path: string; body?: { client: string; state?: unknown } }

describe('joinNote', () => {
  let calls: Call[]
  const others: PresentClient[] = [{ client: 'other', user_id: 'u2', name: 'Bea' }]
  const send = (method: 'PUT' | 'DELETE', path: string, body?: unknown) => {
    calls.push({ method, path, body: body as Call['body'] })
    return Promise.resolve({ clients: [...others, { client: (body as { client?: string } | undefined)?.client ?? '', user_id: 'u1', name: 'Me' }] })
  }
  beforeEach(() => { calls = []; vi.useFakeTimers() })
  afterEach(() => vi.useRealTimers())

  it('joins at once, lists the others without itself, and leaves with a DELETE', async () => {
    const h = joinNote('n1', send)
    await vi.advanceTimersByTimeAsync(0)
    expect(calls[0].method).toBe('PUT')
    expect(calls[0].path).toBe('/api/v1/notes/n1/presence')
    expect(presenceNow('n1').map((c) => c.name)).toEqual(['Bea'])
    h.leave()
    expect(calls.at(-1)?.method).toBe('DELETE')
    expect(calls.at(-1)?.path).toContain(`client=${calls[0].body!.client}`)
    expect(presenceNow('n1')).toEqual([])
    tell(JSON.stringify({ note: 'n1', clients: others }))
    expect(presenceNow('n1')).toEqual([])
  })

  it('sends the caret at most five times a second and beats every 15 seconds', async () => {
    const h = joinNote('n1', send)
    await vi.advanceTimersByTimeAsync(0)
    for (let i = 0; i < 10; i++) h.move({ pos: i, before: 'ab', after: 'cd' })
    await vi.advanceTimersByTimeAsync(250)
    const puts = calls.filter((c) => c.method === 'PUT')
    expect(puts).toHaveLength(2)
    expect(puts[1].body!.state).toEqual({ pos: 9, before: 'ab', after: 'cd' })
    await vi.advanceTimersByTimeAsync(15_000)
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(3)
    h.leave()
    await vi.advanceTimersByTimeAsync(30_000)
    expect(calls.filter((c) => c.method === 'PUT')).toHaveLength(3)
  })

  it('takes the room from live events for its note only', async () => {
    const h = joinNote('n1', () => Promise.resolve({}))
    tell(JSON.stringify({ note: 'n2', clients: [{ client: 'x', user_id: 'u3', name: 'Cy' }] }))
    tell('not json')
    expect(presenceNow('n1')).toEqual([])
    tell(JSON.stringify({ note: 'n1', clients: others }))
    expect(presenceNow('n1').map((c) => c.user_id)).toEqual(['u2'])
    h.leave()
  })
})

describe('locateCaret', () => {
  const text = 'Buy milk\nCall Ada about the trip\nBuy milk'
  it('keeps the caret where its text still is, nearest the position sent', () => {
    const at = text.lastIndexOf('milk')
    expect(locateCaret(text, { pos: at, before: 'Buy ', after: 'milk' })).toBe(at)
    expect(locateCaret(text, { pos: 2, before: 'Buy ', after: 'milk' })).toBe(4)
  })
  it('follows its text when lines were added above', () => {
    const changed = `New line\n${text}`
    const at = text.indexOf('about')
    expect(locateCaret(changed, { pos: at, before: 'Call Ada ', after: 'about' })).toBe(changed.indexOf('about'))
  })
  it('falls back to the nearer half, then to the clamped position', () => {
    const changed = text.replace('about', 'regarding')
    expect(locateCaret(changed, { pos: 0, before: 'Call Ada ', after: 'about' })).toBe(changed.indexOf('regarding'))
    expect(locateCaret(text, { pos: 500, before: 'zzz', after: 'qqq' })).toBe(text.length)
    expect(locateCaret(text, { pos: 3 })).toBe(3)
  })
})
