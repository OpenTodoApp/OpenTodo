// server-zone-name: every sync tells the server the device's named zone with
// its offset, so the server gives each date its own season's offset.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useDatabase } from './db'
import { resetDeviceId } from './ops'
import { platform } from './platform'
import { stopSync, syncNow } from './sync'

const syncAnswer = () => new Response(JSON.stringify({ applied: 0, ops: [], cursor: 1, hasMore: false, serverTime: Date.now() }), { status: 200, headers: { 'Content-Type': 'application/json' } })

let n = 0
beforeEach(() => {
  useDatabase(`sync-zone-${Date.now()}-${n++}`)
  resetDeviceId()
})

afterEach(() => {
  stopSync()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('sends the zone name with the offset', async () => {
  vi.spyOn(platform.timeZone, 'current').mockReturnValue('Europe/Rome')
  const f = vi.fn(async (url: string, _init?: RequestInit) => (url === '/api/v1/sync' ? syncAnswer() : new Response('{}', { status: 200 })))
  vi.stubGlobal('fetch', f)
  await syncNow()
  const call = f.mock.calls.find((c) => c[0] === '/api/v1/sync')
  const body = JSON.parse(String(call![1]!.body)) as { tz?: string; tzOffset?: number }
  expect(body.tz).toBe('Europe/Rome')
  expect(body.tzOffset).toBe(-new Date().getTimezoneOffset() || 0)
})
