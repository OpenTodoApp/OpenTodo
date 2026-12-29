import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The sync loop talks to the server only through `api`; stub it so each test
// controls the cursor the server reports.
const serverCursor = { value: 5 }
const syncCalls = vi.fn(async () => ({ applied: 0, ops: [], cursor: serverCursor.value, hasMore: false, serverTime: Date.now() }))
// In-app notifications (task-assignment): the server's list and read calls.
const serverNotifications = { value: [] as Record<string, unknown>[] }
const listNotifications = vi.fn(async () => ({ notifications: serverNotifications.value, unread: 0 }))
const readNotification = vi.fn(async (id: string) => {
  serverNotifications.value = serverNotifications.value.map((n) => (n.id === id ? { ...n, readAt: 99 } : n))
})
const calendarEvents = vi.fn(async () => ({ events: [], subscriptions: [] }))
vi.mock('./api', async (orig) => ({
  ...(await orig<typeof import('./api')>()),
  api: {
    sync: (...args: unknown[]) => syncCalls(...(args as [])),
    calendarEvents: () => calendarEvents(),
    calendarFeedsSwitch: { get: async () => ({ enabled: true }) },
    calendarSyncSwitch: { get: async () => ({ enabled: false }) },
    listNotifications: () => listNotifications(),
    readNotification: (id: string) => readNotification(id),
  },
  ApiError: class ApiError extends Error {
    constructor(public status: number, public code: string, message: string) {
      super(message)
    }
  },
}))

import { clearLocalData, db, getMeta, setMeta } from './db'
import { useDatabase } from './db'
import { applyOps, createTask, mutate, resetDeviceId } from './ops'
import { followSharedDueChanges } from './reminders'
import { compareByPosition } from './ordering'
import { ApiError } from './api'
import { markTaskNotificationsRead } from './notifications'

import { describeRejected } from './sharing'
import { dismissRejected, startSync, stopSync, stopSyncAndWait, syncNow, syncSnapshot, UNKNOWN_KINDS_META } from './sync'
import { NetworkError, RequestTimeoutError } from './http'

// The unread notifications in the cache, newest first, and their number.
const unreadNotifications = async () => (await db.notifications.orderBy('createdAt').reverse().toArray()).filter((n) => n.readAt === null)
const unreadCount = () => db.notifications.filter((n) => n.readAt === null).count()

/** Minimal stand-in for the browser's EventSource with manual event injection. */
class FakeEventSource {
  static instances: FakeEventSource[] = []
  static get last(): FakeEventSource {
    return FakeEventSource.instances[FakeEventSource.instances.length - 1]
  }
  url: string
  closed = false
  onopen: ((ev: Event) => void) | null = null
  onerror: ((ev: Event) => void) | null = null
  private handlers = new Map<string, Set<(ev: MessageEvent) => void>>()
  constructor(url: string) {
    this.url = url
    FakeEventSource.instances.push(this)
  }
  addEventListener(type: string, fn: (ev: MessageEvent) => void) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set())
    this.handlers.get(type)!.add(fn)
  }
  removeEventListener(type: string, fn: (ev: MessageEvent) => void) {
    this.handlers.get(type)?.delete(fn)
  }
  close() {
    this.closed = true
  }
  open() {
    this.onopen?.(new Event('open'))
  }
  fail() {
    this.onerror?.(new Event('error'))
  }
  emit(type: string, data: unknown) {
    for (const fn of this.handlers.get(type) ?? []) fn({ data: JSON.stringify(data) } as MessageEvent)
  }
}

// Node's setImmediate is a real macrotask hop that fake-indexeddb also relies on;
// it stays unfaked below, so awaiting it lets IndexedDB work and promise chains
// settle without moving the fake clock. (Not in the DOM lib, hence the cast.)
const { setImmediate: nextTask } = globalThis as unknown as { setImmediate: (fn: () => void) => void }

async function settle(rounds = 25): Promise<void> {
  for (let i = 0; i < rounds; i++) await new Promise<void>((r) => nextTask(r))
}

async function until(cond: () => boolean, what: string): Promise<void> {
  for (let i = 0; i < 400; i++) {
    if (cond()) return
    await new Promise<void>((r) => nextTask(r))
  }
  throw new Error(`timed out waiting for ${what}`)
}

/** Advance fake time, then let the resulting async work finish. */
async function tick(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms)
  await settle()
}

/** Start syncing and wait for the stream to be opened and the first exchange to run. */
async function startConnected(): Promise<FakeEventSource> {
  startSync()
  await until(() => FakeEventSource.instances.length === 1, 'the stream to be created')
  const es = FakeEventSource.last
  es.open()
  await tick(0)
  await until(() => syncCalls.mock.calls.length >= 1, 'the first exchange')
  await settle()
  return es
}

let n = 0
beforeEach(() => {
  useDatabase(`sync-${Date.now()}-${n++}`)
  resetDeviceId()
  FakeEventSource.instances = []
  syncCalls.mockClear()
  listNotifications.mockClear()
  readNotification.mockClear()
  serverNotifications.value = []
  serverCursor.value = 5
  vi.stubGlobal('EventSource', FakeEventSource)
  vi.stubGlobal('window', new EventTarget())
  vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }))
  vi.stubGlobal('navigator', { onLine: true })
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] })
  vi.spyOn(Math, 'random').mockReturnValue(0.5) // jitter factor exactly 1.0
})

afterEach(() => {
  stopSync()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('live channel lifecycle', () => {
  it('opens after start', async () => {
    const es = await startConnected()
    expect(es.url).toMatch(/^\/api\/v1\/sync\/events\?device=[^&]+$/)
    expect(es.closed).toBe(false)
  })

  it('closes on stop', async () => {
    const es = await startConnected()
    stopSync()
    expect(es.closed).toBe(true)
    // No reconnection is attempted after sign-out.
    await tick(60_000)
    expect(FakeEventSource.instances).toHaveLength(1)
  })

  it('connects even when the browser says offline, and keeps trying', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    startSync()
    await until(() => FakeEventSource.instances.length === 1, 'a connection despite the hint')
    FakeEventSource.last.fail()
    await tick(1_100)
    await until(() => FakeEventSource.instances.length === 2, 'the reconnection')
  })
})

describe('wake-ups', () => {
  it('wake-up with stale cursor does not sync', async () => {
    const es = await startConnected()
    expect(await getMeta<number>('cursor', 0)).toBe(5)
    const before = syncCalls.mock.calls.length
    es.emit('ops', { cursor: 5 })
    await tick(10)
    es.emit('ops', { cursor: 3 })
    await tick(10)
    expect(syncCalls.mock.calls.length).toBe(before)
  })

  it('wake-up with newer cursor syncs', async () => {
    const es = await startConnected()
    const before = syncCalls.mock.calls.length
    serverCursor.value = 6
    es.emit('ops', { cursor: 6 })
    await tick(10)
    expect(syncCalls.mock.calls.length).toBe(before + 1)
    expect(await getMeta<number>('cursor', 0)).toBe(6)
  })
})

describe('reconnection', () => {
  it('reconnects with capped backoff', async () => {
    const first = await startConnected()
    first.fail()
    expect(first.closed).toBe(true)
    let count = 1
    for (const expected of [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]) {
      await tick(expected - 1)
      expect(FakeEventSource.instances, `no attempt before ${expected} ms`).toHaveLength(count)
      await tick(1)
      expect(FakeEventSource.instances, `attempt at ${expected} ms`).toHaveLength(count + 1)
      count++
      FakeEventSource.last.fail()
    }
    // A successful open resets the backoff: the next failure retries after 1 s again.
    await tick(30_000)
    const reopened = FakeEventSource.last
    reopened.open()
    await tick(0)
    reopened.fail()
    await tick(999)
    expect(FakeEventSource.instances).toHaveLength(count + 1)
    await tick(1)
    expect(FakeEventSource.instances).toHaveLength(count + 2)
  })

  it('treats a stream that never opens as a failed attempt', async () => {
    startSync()
    await until(() => FakeEventSource.instances.length === 1, 'the stream to be created')
    await tick(9_999)
    expect(FakeEventSource.instances).toHaveLength(1)
    await tick(1)
    expect(FakeEventSource.instances[0].closed).toBe(true)
    await tick(1_000)
    expect(FakeEventSource.instances).toHaveLength(2)
  })

  it('syncs on reconnect', async () => {
    const first = await startConnected()
    const before = syncCalls.mock.calls.length
    first.fail()
    await tick(1_000)
    expect(FakeEventSource.instances).toHaveLength(2)
    expect(syncCalls.mock.calls.length).toBe(before)
    FakeEventSource.last.open()
    await tick(0)
    expect(syncCalls.mock.calls.length).toBe(before + 1)
  })
})

describe('polling fallback', () => {
  it('interval relaxes when live and restores on disconnect', async () => {
    const es = await startConnected()
    const before = syncCalls.mock.calls.length
    // Connected: the 30 s poll is silent, the 5 min safety net still fires.
    await tick(30_000)
    expect(syncCalls.mock.calls.length).toBe(before)
    await tick(270_000)
    expect(syncCalls.mock.calls.length).toBe(before + 1)
    // Disconnected (the server stays unreachable: every attempt fails): back to 30 s.
    es.fail()
    const afterDrop = syncCalls.mock.calls.length
    const failer = setInterval(() => {
      const last = FakeEventSource.last
      if (last && !last.closed) last.fail()
    }, 100)
    await tick(30_000)
    clearInterval(failer)
    expect(syncCalls.mock.calls.length).toBe(afterDrop + 1)
    expect(FakeEventSource.instances.length).toBeGreaterThan(1)
  })
})

describe('restore re-seed (log generation)', () => {
  type SentOp = { id: string; entity: string; entityId: string; field: string; value: unknown; ts: number; device: string }
  const sent = () => syncCalls.mock.calls.map((c) => (c as unknown as [string, number, SentOp[]]))

  /** Local state written by two devices, as if synced long ago. */
  async function seedLocal() {
    await applyOps([
      { id: 'a1', entity: 'project', entityId: 'p1', field: 'name', value: 'Home', ts: 100, device: 'devA' },
      { id: 'a2', entity: 'task', entityId: 't1', field: 'title', value: 'Buy milk', ts: 200, device: 'devA' },
      { id: 'a3', entity: 'task', entityId: 't1', field: 'project_id', value: 'p1', ts: 201, device: 'devA' },
      { id: 'b1', entity: 'task', entityId: 't1', field: 'title', value: 'Buy oat milk', ts: 300, device: 'devB' },
      { id: 'b2', entity: 'task', entityId: 't2', field: 'title', value: 'Created after the backup', ts: 400, device: 'devB' },
      { id: 'b3', entity: 'label', entityId: 'l1', field: 'name', value: 'errand', ts: 410, device: 'devB' },
      { id: 'b4', entity: 'view', entityId: 'v1', field: 'name', value: 'Work', ts: 420, device: 'devB' },
    ])
    await setMeta('generation', 'gen-before')
    await setMeta(UNKNOWN_KINDS_META, {})
    await setMeta('cursor', 42)
  }

  /** The restored server: new generation, cursor 2 after the re-seed pull. */
  function restoredServer() {
    syncCalls.mockImplementation((async (...args: unknown[]) => {
      const cursor = args[1] as number
      return { applied: (args[2] as unknown[]).length, ops: [], cursor: cursor === 0 ? 2 : cursor, hasMore: false, serverTime: Date.now(), generation: 'gen-after' }
    }) as never)
  }

  it('reseedsAfterGenerationChange', async () => {
    await seedLocal()
    // An edit made offline is still waiting in the outbox; it must survive.
    await db.outbox.add({ id: 'pending-1', entity: 'task', entityId: 't2', field: 'priority', value: 1, ts: 500, device: 'me' })
    restoredServer()
    await syncNow()
    const calls = sent()
    // First exchange: old cursor, discovers the new generation.
    expect(calls[0][1]).toBe(42)
    expect(calls[0][2].map((o) => o.id)).toContain('pending-1')
    // Then everything is re-sent from cursor 0.
    const reseed = calls.slice(1)
    expect(reseed.length).toBeGreaterThan(0)
    expect(reseed[0][1]).toBe(0)
    const ops = reseed.flatMap((c) => c[2])
    const fields = ops.map((o) => `${o.entity}:${o.entityId}:${o.field}`).sort()
    expect(fields).toEqual(['label:l1:name', 'project:p1:name', 'task:t1:project_id', 'task:t1:title', 'task:t2:title', 'view:v1:name'])
    expect(await getMeta('generation', '')).toBe('gen-after')
    expect(await getMeta('cursor', -1)).toBe(2)
    expect(await db.outbox.count()).toBe(0)
    // Steady state: the next exchange does not re-seed again.
    syncCalls.mockClear()
    await syncNow()
    expect(sent()).toHaveLength(1)
    expect(sent()[0][2]).toHaveLength(0)
  })

  it('reseedKeepsOriginalClocks', async () => {
    await seedLocal()
    restoredServer()
    await syncNow()
    const ops = sent().slice(1).flatMap((c) => c[2])
    const title = ops.find((o) => o.entityId === 't1' && o.field === 'title')!
    expect(title).toMatchObject({ value: 'Buy oat milk', ts: 300, device: 'devB' })
    const project = ops.find((o) => o.entityId === 't1' && o.field === 'project_id')!
    expect(project).toMatchObject({ value: 'p1', ts: 201, device: 'devA' })
    // Fresh op ids, so the server does not drop them as duplicates of pre-restore ops.
    expect(ops.every((o) => !['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].includes(o.id))).toBe(true)
  })

  it('reseedDoesNotDuplicateEntities', async () => {
    await seedLocal()
    restoredServer()
    await syncNow()
    const ops = sent().slice(1).flatMap((c) => c[2])
    expect(await db.tasks.count()).toBe(2)
    expect(await db.projects.count()).toBe(1)
    expect(await db.labels.count()).toBe(1)
    // Replaying the re-seed on another device yields the same entities and values.
    const local = await db.tasks.toArray()
    useDatabase(`sync-other-${Date.now()}-${n++}`)
    await applyOps(ops as never)
    const other = await db.tasks.toArray()
    expect(other.map((t) => t.id).sort()).toEqual(local.map((t) => t.id).sort())
    expect(other.find((t) => t.id === 't1')?.title).toBe('Buy oat milk')
    expect(await db.projects.count()).toBe(1)
  })

  it('two devices re-seeding concurrently converge on the greatest timestamp', async () => {
    // Device A edited t1.title at ts 300 after the backup; device B holds ts 250.
    const a = [{ id: 'x1', entity: 'task', entityId: 't1', field: 'title', value: 'A wins', ts: 300, device: 'devA' }]
    const b = [{ id: 'y1', entity: 'task', entityId: 't1', field: 'title', value: 'B loses', ts: 250, device: 'devB' }]
    const reseeded: SentOp[] = []
    for (const local of [a, b]) {
      useDatabase(`sync-dev-${Date.now()}-${n++}`)
      resetDeviceId()
      await applyOps(local as never)
      await setMeta('generation', 'gen-before')
      syncCalls.mockClear()
      restoredServer()
      await syncNow()
      reseeded.push(...sent().slice(1).flatMap((c) => c[2]))
    }
    // The server (and every device) applies the union by last-writer-wins.
    for (const order of [reseeded, [...reseeded].reverse()]) {
      useDatabase(`sync-merge-${Date.now()}-${n++}`)
      await applyOps(order as never)
      expect((await db.tasks.get('t1'))?.title).toBe('A wins')
    }
  })

  /** The restored server, refusing reserved devices as /api/v1/sync does (mcp-write-tools D4). */
  function strictRestoredServer() {
    const reserved = (d: string) => d === 'server' || d.startsWith('server:') || /^(agent|caldav|public|issues|page|rule|calsync):/.test(d)
    syncCalls.mockImplementation((async (...args: unknown[]) => {
      const cursor = args[1] as number
      const ops = args[2] as SentOp[]
      if (ops.some((o) => reserved(o.device))) throw new ApiError(400, 'invalid_op', 'op device: server and ids starting with agent:, caldav: or public: are reserved')
      return { applied: ops.length, ops: [], cursor: cursor === 0 ? 2 : cursor, hasMore: false, serverTime: Date.now(), generation: 'gen-after' }
    }) as never)
  }

  // reseed-reserved-devices D1: a field last written through REST, an AI assistant or
  // CalDAV goes back with this device's id and its original time, so the server takes it.
  it('re-seeds fields last written by the server or an assistant, and the exchange completes', async () => {
    await applyOps([
      { id: 'r1', entity: 'task', entityId: 't9', field: 'title', value: 'From n8n', ts: 600, device: 'server' },
      { id: 'r2', entity: 'task', entityId: 't9', field: 'priority', value: 2, ts: 610, device: 'agent:tok1' },
      { id: 'r3', entity: 'task', entityId: 't9', field: 'notes', value: 'mine', ts: 620, device: 'devA' },
    ])
    await setMeta('generation', 'gen-before')
    strictRestoredServer()
    await syncNow()
    expect(syncSnapshot().state).toBe('idle')
    expect(await db.outbox.count()).toBe(0)
    expect(await getMeta('generation', '')).toBe('gen-after')
    const ops = sent().flatMap((c) => c[2])
    const me = sent()[0][0]
    expect(ops.find((o) => o.field === 'title')).toMatchObject({ value: 'From n8n', ts: 600, device: me })
    expect(ops.find((o) => o.field === 'priority')).toMatchObject({ value: 2, ts: 610, device: me })
    // A field this or another device wrote keeps its clock as before.
    expect(ops.find((o) => o.field === 'notes')).toMatchObject({ ts: 620, device: 'devA' })
  })

  // reseed-reserved-devices D2: an outbox an earlier build filled with such ops is not stuck for good.
  it('sends an outbox an earlier re-seed left with reserved devices', async () => {
    await db.outbox.add({ id: 'stuck-1', entity: 'task', entityId: 't9', field: 'title', value: 'From n8n', ts: 600, device: 'server' })
    await db.outbox.add({ id: 'stuck-2', entity: 'task', entityId: 't9', field: 'due', value: null, ts: 601, device: 'caldav:pw1' })
    await setMeta('generation', 'gen-after')
    strictRestoredServer()
    await syncNow()
    expect(syncSnapshot().state).toBe('idle')
    expect(await db.outbox.count()).toBe(0)
  })

  it('adopts the first generation it sees without re-seeding', async () => {
    await applyOps([{ id: 'a1', entity: 'task', entityId: 't1', field: 'title', value: 'x', ts: 1, device: 'd' }])
    restoredServer()
    await syncNow()
    expect(sent()).toHaveLength(1)
    expect(await getMeta('generation', '')).toBe('gen-after')
  })
})

describe('second-factor policy (mfa-totp)', () => {
  it('maps mfa_enrolment_required to the restricted state and uploads queued edits after enrolment', async () => {
    await db.outbox.add({ id: 'queued-1', entity: 'task', entityId: 't9', field: 'title', value: 'Written while restricted', ts: 900, device: 'me' })
    syncCalls.mockImplementationOnce((async () => {
      throw new ApiError(403, 'mfa_enrolment_required', 'set up two-factor authentication')
    }) as never)
    await syncNow()
    expect(syncSnapshot().state).toBe('restricted')
    expect(syncSnapshot().error).toContain('two-factor')
    // Nothing was accepted, so the edit is still queued.
    expect(await db.outbox.count()).toBe(1)

    // After enrolment the next exchange uploads it.
    await syncNow()
    const sentOps = (syncCalls.mock.calls.at(-1) as unknown as [string, number, { id: string }[]])[2]
    expect(sentOps.map((o) => o.id)).toEqual(['queued-1'])
    expect(await db.outbox.count()).toBe(0)
    expect(syncSnapshot().state).toBe('idle')
  })
})

describe('demo write budget (demo-sandboxes)', () => {
  it('maps demo_limit to the limited state and keeps the queue', async () => {
    await db.outbox.add({ id: 'queued-2', entity: 'task', entityId: 't8', field: 'title', value: 'Over the budget', ts: 901, device: 'me' })
    syncCalls.mockImplementationOnce((async () => {
      throw new ApiError(429, 'demo_limit', 'this demo sandbox may save at most 600 changes per hour; try again later')
    }) as never)
    await syncNow()
    expect(syncSnapshot().state).toBe('limited')
    expect(syncSnapshot().error).toContain('600 changes')
    expect(await db.outbox.count()).toBe(1)
    // When the budget allows again the queued edit goes out.
    await syncNow()
    expect(await db.outbox.count()).toBe(0)
    expect(syncSnapshot().state).toBe('idle')
  })
})

describe('project sharing', () => {
  type SentOp = { id: string; entity: string; entityId: string; field: string; value: unknown; ts: number; device: string }
  const membership = (projectId: string, role: string) => ({
    projectId, role, ownerId: 'alice', members: [{ userId: 'alice', name: 'Alice', email: 'a@example.com', role: 'owner' }],
  })
  /** The server answers with the given extras on every exchange. */
  function server(extra: (sent: SentOp[]) => Record<string, unknown>) {
    syncCalls.mockImplementation((async (...args: unknown[]) => {
      const sentOps = args[2] as SentOp[]
      return { applied: 0, ops: [], cursor: serverCursor.value, hasMore: false, serverTime: Date.now(), ...extra(sentOps) }
    }) as never)
  }

  it('stores memberships', async () => {
    server(() => ({ memberships: [membership('p1', 'editor')] }))
    await syncNow()
    expect(await db.memberships.toArray()).toEqual([membership('p1', 'editor')])
    // The server's list replaces the cache on every sync (role changed elsewhere).
    server(() => ({ memberships: [membership('p1', 'viewer')] }))
    await syncNow()
    expect((await db.memberships.get('p1'))?.role).toBe('viewer')
    // An older server sends no list: the cache is kept as is.
    server(() => ({}))
    await syncNow()
    expect(await db.memberships.count()).toBe(1)
  })

  it('purges removed project locally', async () => {
    await applyOps([
      { id: 's1', entity: 'project', entityId: 'shared', field: 'name', value: 'Home', ts: 1, device: 'A' },
      { id: 's2', entity: 'task', entityId: 'st', field: 'project_id', value: 'shared', ts: 1, device: 'A' },
      { id: 's3', entity: 'task', entityId: 'sub', field: 'project_id', value: 'shared', ts: 1, device: 'A' },
      { id: 'm1', entity: 'project', entityId: 'mine', field: 'name', value: 'Mine', ts: 1, device: 'B' },
      { id: 'm2', entity: 'task', entityId: 'mt', field: 'project_id', value: 'mine', ts: 1, device: 'B' },
      { id: 'm3', entity: 'task', entityId: 'inbox', field: 'title', value: 'Inbox task', ts: 1, device: 'B' },
    ])
    server(() => ({ memberships: [membership('shared', 'editor')] }))
    await syncNow()
    // Removed: the next response no longer lists the project.
    server(() => ({ memberships: [] }))
    await syncNow()
    expect(await db.projects.get('shared')).toBeUndefined()
    expect(await db.tasks.get('st')).toBeUndefined()
    expect(await db.tasks.get('sub')).toBeUndefined()
    expect(await db.memberships.count()).toBe(0)
    // Personal data is untouched.
    expect((await db.projects.get('mine'))?.name).toBe('Mine')
    expect(await db.tasks.get('mt')).toBeDefined()
    expect(await db.tasks.get('inbox')).toBeDefined()
  })

  it('rejected op restores server value', async () => {
    await applyOps([
      { id: 'w1', entity: 'task', entityId: 't1', field: 'title', value: 'Milk', ts: 1, device: 'alice-dev' },
      { id: 'w2', entity: 'task', entityId: 't1', field: 'project_id', value: 'p1', ts: 1, device: 'alice-dev' },
      { id: 'w3', entity: 'project', entityId: 'p1', field: 'name', value: 'Home', ts: 1, device: 'alice-dev' },
    ])
    // Offline edits: one to an existing task, one task created from scratch.
    await mutate('task', 't1', { title: 'Oat milk' })
    await mutate('task', 'local-only', { title: 'Viewer draft', project_id: 'p1' })
    server((sentOps) => ({
      rejected: sentOps.map((o) => ({ id: o.id, reason: 'forbidden' })),
      // The server's winning op for the refused field travels in the same response.
      ops: [{ id: 'w1', entity: 'task', entityId: 't1', field: 'title', value: 'Milk', ts: 1, device: 'alice-dev', seq: 3 }],
      memberships: [membership('p1', 'viewer')],
    }))
    await syncNow()
    expect(await db.outbox.count()).toBe(0)
    const t1 = await db.tasks.get('t1')
    expect(t1?.title).toBe('Milk')
    expect(t1?._clock.title).toEqual({ ts: 1, device: 'alice-dev' })
    // A task that only ever existed on this device is gone.
    expect(await db.tasks.get('local-only')).toBeUndefined()
    // One exchange, then the loop stops: nothing is retried.
    expect(syncCalls).toHaveBeenCalledTimes(1)
    // The user is told what was refused, naming the project and the tasks.
    const notice = syncSnapshot().rejected
    expect(notice?.count).toBe(3)
    expect(notice?.projects).toEqual(['Home'])
    expect(notice?.tasks).toContain('Oat milk')
    dismissRejected()
    expect(syncSnapshot().rejected).toBeNull()
  })
})

describe('notifications', () => {
  const assigned = (id: string, taskId: string, createdAt: number) => ({
    id, kind: 'assigned', createdAt, readAt: null,
    payload: { assigneeId: 'bob', actorId: 'alice', actorName: 'Alice', taskId, taskTitle: 'Milk', projectId: 'p', projectName: 'Home', at: createdAt },
  })

  it('caches notifications and counts unread', async () => {
    syncCalls.mockImplementation(async () => ({ applied: 0, ops: [], cursor: serverCursor.value, hasMore: false, serverTime: Date.now() }))
    serverNotifications.value = [assigned('n1', 't1', 10), assigned('n2', 't2', 20)]
    // The first exchange of a session fetches the list even without new ops.
    await syncNow()
    expect(listNotifications).toHaveBeenCalledTimes(1)
    expect(await unreadCount()).toBe(2)
    expect((await unreadNotifications()).map((n) => n.id)).toEqual(['n2', 'n1'])
    // A quiet exchange does not fetch again; one that brings ops does.
    await syncNow()
    expect(listNotifications).toHaveBeenCalledTimes(1)
    serverNotifications.value = [assigned('n3', 't3', 30), ...serverNotifications.value]
    syncCalls.mockImplementationOnce((async () => ({
      applied: 0, cursor: 6, hasMore: false, serverTime: Date.now(),
      ops: [{ id: 'a1', entity: 'task', entityId: 't3', field: 'assignee_id', value: 'bob', ts: 5, device: 'alice-dev', seq: 6 }],
    })) as never)
    await syncNow()
    expect(listNotifications).toHaveBeenCalledTimes(2)
    expect(await unreadCount()).toBe(3)
    // Opening a task marks its notifications read locally at once, then on the server.
    vi.stubGlobal('navigator', { onLine: false })
    readNotification.mockRejectedValueOnce(new TypeError('offline'))
    expect(await markTaskNotificationsRead('t1')).toBe(1)
    expect(await unreadCount()).toBe(2)
    await settle()
    // Still read after a refresh that happens before the server confirmed it...
    vi.stubGlobal('navigator', { onLine: true })
    syncCalls.mockImplementationOnce((async () => ({
      applied: 0, cursor: 7, hasMore: false, serverTime: Date.now(),
      ops: [{ id: 'a2', entity: 'task', entityId: 't9', field: 'title', value: 'x', ts: 6, device: 'alice-dev', seq: 7 }],
    })) as never)
    await syncNow()
    expect(readNotification).toHaveBeenCalledWith('n1')
    expect(await unreadCount()).toBe(2)
    expect((serverNotifications.value.find((n) => n.id === 'n1') as { readAt: number | null }).readAt).toBe(99)
    // ...and the server state wins once confirmed.
    expect((await db.notifications.get('n1'))?.readPending).toBeFalsy()
  })

  it('a refused assignment falls back to unassigned with a membership notice', async () => {
    await applyOps([
      { id: 'w1', entity: 'task', entityId: 't1', field: 'project_id', value: 'p1', ts: 1, device: 'alice-dev' },
      { id: 'w2', entity: 'project', entityId: 'p1', field: 'name', value: 'Home', ts: 1, device: 'alice-dev' },
    ])
    await mutate('task', 't1', { assignee_id: 'bob' })
    syncCalls.mockImplementationOnce((async (...args: unknown[]) => ({
      applied: 0, ops: [], cursor: 5, hasMore: false, serverTime: Date.now(),
      rejected: (args[2] as { id: string }[]).map((o) => ({ id: o.id, reason: 'not_a_member' })),
    })) as never)
    await syncNow()
    expect((await db.tasks.get('t1'))?.assignee_id).toBeNull()
    const notice = syncSnapshot().rejected
    expect(notice?.assignments).toBe(1)
    expect(describeRejected(notice!)).toMatch(/no longer a member of Home/)
  })
})

describe('task-dependencies', () => {
  it('a blocked_by refused as a cycle takes the server value, or none', async () => {
    await applyOps([
      { id: 'd1', entity: 'task', entityId: 'a', field: 'title', value: 'Confirm dates', ts: 1, device: 'other' },
      { id: 'd2', entity: 'task', entityId: 'b', field: 'title', value: 'Book flights', ts: 1, device: 'other' },
      { id: 'd3', entity: 'task', entityId: 'c', field: 'title', value: 'Pack', ts: 1, device: 'other' },
      { id: 'd4', entity: 'task', entityId: 'c', field: 'blocked_by', value: ['b'], ts: 1, device: 'other' },
    ])
    // Offline: a waits for b (no server value), c now waits for a too.
    await mutate('task', 'a', { blocked_by: ['b'] })
    await mutate('task', 'c', { blocked_by: ['b', 'a'] })
    syncCalls.mockImplementationOnce((async (...args: unknown[]) => ({
      applied: 0, cursor: 5, hasMore: false, serverTime: Date.now(),
      rejected: (args[2] as { id: string }[]).map((o) => ({ id: o.id, reason: 'cycle' })),
      ops: [{ id: 'd4', entity: 'task', entityId: 'c', field: 'blocked_by', value: ['b'], ts: 1, device: 'other', seq: 4 }],
    })) as never)
    await syncNow()
    expect((await db.tasks.get('a'))?.blocked_by).toEqual([])
    expect((await db.tasks.get('c'))?.blocked_by).toEqual(['b'])
    expect(syncSnapshot().rejected?.count).toBe(2)
  })
})

describe('trash-and-history', () => {
  it('purged ids are removed locally', async () => {
    await applyOps([
      { id: 'p1', entity: 'task', entityId: 'gone', field: 'title', value: 'Purged', ts: 1, device: 'A' },
      { id: 'p2', entity: 'task', entityId: 'gone', field: 'deleted_at', value: 5, ts: 2, device: 'A' },
      { id: 'p3', entity: 'task', entityId: 'kept', field: 'title', value: 'Kept', ts: 1, device: 'A' },
    ])
    // A stale offline edit for the purged task is still queued.
    await mutate('task', 'gone', { title: 'Offline edit' })
    let first = true
    syncCalls.mockImplementation((async () => {
      const purged = first ? [{ entity: 'task', entityId: 'gone' }] : []
      first = false
      return { applied: 0, duplicates: 1, ops: [], cursor: serverCursor.value, hasMore: false, serverTime: Date.now(), purged, trashRetentionDays: 7 }
    }) as never)
    await syncNow()
    expect(await db.tasks.get('gone')).toBeUndefined()
    expect(await db.tasks.get('kept')).toBeDefined()
    expect(await db.outbox.count()).toBe(0)
    expect(await getMeta('trashRetentionDays', 30)).toBe(7)
  })
})

describe('calendar-feeds live signal', () => {
  it('a calendar event refreshes the cached events once; an ops event does not', async () => {
    await setMeta('calendar.events.window', { from: '2026-10-01', to: '2026-11-30', fetchedAt: 1 })
    const es = await startConnected()
    calendarEvents.mockClear()
    es.emit('ops', { cursor: 5 })
    await settle()
    expect(calendarEvents).not.toHaveBeenCalled()
    es.emit('calendar', {})
    await until(() => calendarEvents.mock.calls.length === 1, 'the events refresh')
    await settle()
    expect(calendarEvents).toHaveBeenCalledTimes(1)
  })
})

describe('server limits (multi-tenant-host)', () => {
  type Sent = { id: string; entityId: string }
  const accept = async () => ({ applied: 0, ops: [], cursor: serverCursor.value, hasMore: false, serverTime: Date.now() })

  it('keeps changes a limit refused on the device, syncs the rest and offers them again later', async () => {
    await mutate('task', 'kept', { title: 'Over the limit' })
    await mutate('task', 'fine', { title: 'Fits' })
    syncCalls.mockImplementation((async (...args: unknown[]) => ({
      ...(await accept()),
      rejected: (args[2] as Sent[]).filter((o) => o.entityId === 'kept').map((o) => ({ id: o.id, reason: 'limit_storage' })),
    })) as never)
    await syncNow()
    // The task stays as edited, nothing is queued, and the status says why.
    expect((await db.tasks.get('kept'))?.title).toBe('Over the limit')
    expect(await db.outbox.count()).toBe(0)
    const s = syncSnapshot()
    expect(s.state).toBe('limited')
    expect(s.error).toContain('full')
    expect(s.pending).toBeGreaterThan(0)
    expect(s.rejected).toBeNull()

    // Within the retry interval the held changes are not sent again.
    syncCalls.mockClear()
    syncCalls.mockImplementation(accept as never)
    await syncNow()
    expect((syncCalls.mock.calls.at(-1) as unknown as [string, number, Sent[]])[2]).toEqual([])

    // A minute later they go out and, with room again, are accepted.
    vi.setSystemTime(Date.now() + 61_000)
    await syncNow()
    const resent = (syncCalls.mock.calls.at(-1) as unknown as [string, number, Sent[]])[2]
    expect(resent.length).toBeGreaterThan(0)
    expect(resent.every((o) => o.entityId === 'kept')).toBe(true)
    expect(syncSnapshot().state).toBe('idle')
    expect(syncSnapshot().pending).toBe(0)
  })
})

describe('an op the server cannot accept (sync-invalid-op-alone, invalid-op-ends)', () => {
  type Sent = { id: string; entityId: string }
  const accept = async () => ({ applied: 0, ops: [], cursor: serverCursor.value, hasMore: false, serverTime: Date.now() })

  it('keeps a field the server does not know on the device, says so, and offers it again later', async () => {
    await mutate('task', 'odd', { title: 'Not accepted' })
    await mutate('task', 'fine', { title: 'Fits' })
    syncCalls.mockImplementation((async (...args: unknown[]) => ({
      ...(await accept()),
      rejected: (args[2] as Sent[]).filter((o) => o.entityId === 'odd').map((o) => ({ id: o.id, reason: 'unknown_field' })),
    })) as never)
    await syncNow()
    // The change is not forgotten: the row stays as edited, and the status names it.
    expect((await db.tasks.get('odd'))?.title).toBe('Not accepted')
    expect((await db.tasks.get('fine'))?.title).toBe('Fits')
    expect(await db.outbox.count()).toBe(0)
    const s = syncSnapshot()
    expect(s.state).toBe('error')
    expect(s.error).toContain('could not accept')
    expect(s.pending).toBeGreaterThan(0)
    expect(s.rejected).toBeNull()

    // A minute later it goes out again; a server that now accepts it clears the error.
    syncCalls.mockClear()
    syncCalls.mockImplementation(accept as never)
    vi.setSystemTime(Date.now() + 61_000)
    await syncNow()
    const resent = (syncCalls.mock.calls.at(-1) as unknown as [string, number, Sent[]])[2]
    expect(resent.length).toBeGreaterThan(0)
    expect(resent.every((o) => o.entityId === 'odd')).toBe(true)
    expect(syncSnapshot().state).toBe('idle')
    expect(syncSnapshot().pending).toBe(0)
  })
  // invalid-op-ends D2: a value the server will never accept ends like any refused
  // change: nothing is held, the server's value wins, and the notice says why.
  it('ends a value the server will never accept: the server value returns and a notice says so', async () => {
    await applyOps([{ id: 's1', entity: 'task', entityId: 'odd', field: 'title', value: 'Stored', ts: 100, device: 'other' }])
    await mutate('task', 'odd', { title: 'Refused' })
    let sentOnce = false
    syncCalls.mockImplementation((async (...args: unknown[]) => {
      const sent = args[2] as (Sent & { field: string })[]
      const refused = sent.filter((o) => o.entityId === 'odd')
      const first = !sentOnce && refused.length > 0
      sentOnce ||= first
      return {
        ...(await accept()),
        rejected: refused.map((o) => ({ id: o.id, reason: 'invalid' })),
        // The server's own value travels with the answer, as for any refused field.
        ops: first ? [{ id: 's1', entity: 'task', entityId: 'odd', field: 'title', value: 'Stored', ts: 100, device: 'other', seq: 1 }] : [],
      }
    }) as never)
    await syncNow()
    expect((await db.tasks.get('odd'))?.title).toBe('Stored')
    expect(await db.outbox.count()).toBe(0)
    const s = syncSnapshot()
    expect(s.state).toBe('idle')
    expect(s.pending).toBe(0)
    expect(s.rejected?.invalid).toBe(1)
    expect(describeRejected(s.rejected!)).toContain('could not accept the value')
    // Nothing is held: a minute later no op is offered again.
    syncCalls.mockClear()
    vi.setSystemTime(Date.now() + 61_000)
    await syncNow()
    expect((syncCalls.mock.calls.at(-1) as unknown as [string, number, Sent[]])[2]).toEqual([])
  })

  it('puts a refused field the server has no value for back to its default', async () => {
    await mutate('task', 'odd2', { title: 'Kept', priority: 1 })
    syncCalls.mockImplementation((async (...args: unknown[]) => ({
      ...(await accept()),
      rejected: (args[2] as (Sent & { field: string })[]).filter((o) => o.entityId === 'odd2' && o.field === 'priority').map((o) => ({ id: o.id, reason: 'invalid' })),
    })) as never)
    await syncNow()
    const row = await db.tasks.get('odd2')
    expect(row?.title).toBe('Kept')
    expect(row?.priority).toBe(4)
  })
})

describe('every entity kind (client-data-safety)', () => {
  type SentOp = { id: string; entity: string; entityId: string; field: string; value: unknown; ts: number; device: string }
  function server(extra: (sent: SentOp[]) => Record<string, unknown>) {
    syncCalls.mockImplementation((async (...args: unknown[]) => {
      const sentOps = args[2] as SentOp[]
      return { applied: 0, ops: [], cursor: serverCursor.value, hasMore: false, serverTime: Date.now(), ...extra(sentOps) }
    }) as never)
  }

  it('re-seeds custom field definitions after a restore', async () => {
    await applyOps([
      { id: 'p', entity: 'project', entityId: 'p1', field: 'name', value: 'Home', ts: 100, device: 'devA' },
      { id: 'f1', entity: 'field', entityId: 'fd1', field: 'name', value: 'Effort', ts: 110, device: 'devA' },
      { id: 'f2', entity: 'field', entityId: 'fd1', field: 'project_id', value: 'p1', ts: 111, device: 'devA' },
    ])
    await setMeta('generation', 'gen-before')
    await setMeta(UNKNOWN_KINDS_META, {})
    await setMeta('cursor', 42)
    syncCalls.mockImplementation((async (...args: unknown[]) => {
      const cursor = args[1] as number
      return { applied: 0, ops: [], cursor: cursor === 0 ? 2 : cursor, hasMore: false, serverTime: Date.now(), generation: 'gen-after' }
    }) as never)
    await syncNow()
    const ops = syncCalls.mock.calls.slice(1).flatMap((c) => (c as unknown as [string, number, SentOp[]])[2])
    expect(ops.map((o) => `${o.entity}:${o.entityId}:${o.field}`).sort()).toEqual(['field:fd1:name', 'field:fd1:project_id', 'project:p1:name'])
    expect(ops.find((o) => o.field === 'name' && o.entity === 'field')).toMatchObject({ value: 'Effort', ts: 110, device: 'devA' })
  })

  it('a refused custom field change is forgotten and takes the server value', async () => {
    await applyOps([
      { id: 'p', entity: 'project', entityId: 'p1', field: 'name', value: 'Home', ts: 1, device: 'alice-dev' },
      { id: 'f1', entity: 'field', entityId: 'fd1', field: 'name', value: 'Effort', ts: 1, device: 'alice-dev' },
      { id: 'f2', entity: 'field', entityId: 'fd1', field: 'project_id', value: 'p1', ts: 1, device: 'alice-dev' },
    ])
    await mutate('field', 'fd1', { name: 'Mine' })
    await mutate('field', 'local-field', { name: 'Draft', project_id: 'p1' })
    server((sentOps) => ({
      rejected: sentOps.map((o) => ({ id: o.id, reason: 'forbidden' })),
      ops: [{ id: 'f1', entity: 'field', entityId: 'fd1', field: 'name', value: 'Effort', ts: 1, device: 'alice-dev', seq: 3 }],
    }))
    await syncNow()
    expect(syncSnapshot().state).not.toBe('error')
    expect((await db.fields.get('fd1'))?.name).toBe('Effort')
    expect(await db.fields.get('local-field')).toBeUndefined()
    expect(await db.tasks.get('fd1')).toBeUndefined()
  })

  it('a refused attachment is dropped without an error', async () => {
    await applyOps([{ id: 'w1', entity: 'task', entityId: 't1', field: 'title', value: 'Milk', ts: 1, device: 'alice-dev' }])
    await mutate('attachment', 'a1', { task_id: 't1', name: 'example.org', url: 'https://example.org/', mime: 'text/uri-list', size: 0 })
    server((sentOps) => ({ rejected: sentOps.map((o) => ({ id: o.id, reason: 'forbidden' })) }))
    await syncNow()
    expect(syncSnapshot().state).not.toBe('error')
    expect(syncSnapshot().rejected?.count).toBeGreaterThan(0)
    expect(await db.attachments.get('a1')).toBeUndefined()
    expect(await db.outbox.count()).toBe(0)
  })
})

describe('malformed answers (client-data-safety)', () => {
  it('a 200 answer that is not a sync response keeps the queued edits', async () => {
    await mutate('task', 't1', { title: 'Offline edit' })
    expect(await db.outbox.count()).toBe(1)
    // What api.parse yields for a proxy's HTML page with status 200.
    syncCalls.mockImplementationOnce((async () => ({})) as never)
    await syncNow()
    expect(syncSnapshot().state).toBe('error')
    expect(await db.outbox.count()).toBe(1)
    expect(await getMeta('cursor', -1)).toBe(-1)
    // The next real exchange uploads it.
    await syncNow()
    const sent = syncCalls.mock.calls.at(-1) as unknown as [string, number, { field: string }[]]
    expect(sent[2].map((o) => o.field)).toContain('title')
    expect(await db.outbox.count()).toBe(0)
  })
})

describe('server errors (test-integrity)', () => {
  it('a 5xx answer keeps the queued edits and the cursor; the next exchange uploads them', async () => {
    await mutate('task', 't1', { title: 'Offline edit' })
    await setMeta(UNKNOWN_KINDS_META, {})
    await setMeta('cursor', 3)
    syncCalls.mockImplementationOnce((async () => {
      throw new ApiError(503, 'unavailable', 'the server is restarting')
    }) as never)
    await syncNow()
    expect(syncSnapshot().state).toBe('error')
    expect(await db.outbox.count()).toBe(1)
    expect(await getMeta('cursor', -1)).toBe(3)
    await syncNow()
    const sent = syncCalls.mock.calls.at(-1) as unknown as [string, number, { field: string }[]]
    expect(sent[1]).toBe(3)
    expect(sent[2].map((o) => o.field)).toContain('title')
    expect(await db.outbox.count()).toBe(0)
    expect(syncSnapshot().state).toBe('idle')
  })
})

describe('local read errors', () => {
  it('a failing first read of the outbox shows a sync error; the next exchange runs', async () => {
    await mutate('task', 't1', { title: 'Offline edit' })
    vi.spyOn(db.outbox, 'count').mockRejectedValueOnce(new Error('IndexedDB is unavailable'))
    await expect(syncNow()).resolves.toBeUndefined()
    expect(syncSnapshot().state).toBe('error')
    expect(syncSnapshot().error).toBe('IndexedDB is unavailable')
    expect(syncCalls).not.toHaveBeenCalled()
    await syncNow()
    expect(syncCalls).toHaveBeenCalledTimes(1)
    expect(await db.outbox.count()).toBe(0)
    expect(syncSnapshot().state).toBe('idle')
  })
})

describe('sign-out during an exchange (client-sync-robustness)', () => {
  it('an exchange still waiting for the server writes nothing after sign-out', async () => {
    await mutate('task', 't1', { title: 'Mine' })
    let answer!: (v: unknown) => void
    let signal: AbortSignal | undefined
    syncCalls.mockImplementationOnce(((...args: unknown[]) => {
      signal = args[5] as AbortSignal
      return new Promise((r) => { answer = r })
    }) as never)
    const run = syncNow()
    await until(() => syncCalls.mock.calls.length === 1, 'the request')
    // Sign-out: stop, wait for the exchange, clear (App's clearDeviceData).
    const stopped = stopSyncAndWait()
    expect(signal?.aborted).toBe(true)
    // The previous account's answer arrives anyway (a fetch that ignores the abort).
    answer({ applied: 1, ops: [{ id: 'r1', entity: 'task', entityId: 'theirs', field: 'title', value: 'Previous account', ts: 5, device: 'x', seq: 9 }], cursor: 99, hasMore: false, serverTime: Date.now() })
    await stopped
    await run
    await clearLocalData()
    await settle()
    expect(await db.tasks.get('theirs')).toBeUndefined()
    expect(await getMeta('cursor', -1)).toBe(-1)
    expect(await db.tasks.count()).toBe(0)
    expect(syncSnapshot().state).toBe('idle')
  })

  it('the device id is read again after the local data was cleared', async () => {
    await syncNow()
    const first = (syncCalls.mock.calls[0] as unknown as [string])[0]
    await stopSyncAndWait()
    await clearLocalData()
    syncCalls.mockClear()
    await syncNow()
    const second = (syncCalls.mock.calls[0] as unknown as [string])[0]
    expect(second).not.toBe(first)
    expect(await getMeta('device', null)).toBe(second)
  })
})

describe('what counts as offline (client-sync-robustness)', () => {
  it('a TypeError from our own code is an error, not offline', async () => {
    syncCalls.mockImplementationOnce((async () => { throw new TypeError('x is not a function') }) as never)
    await syncNow()
    expect(syncSnapshot().state).toBe('error')
    expect(syncSnapshot().error).toBe('x is not a function')
  })

  it('a network failure is offline and the exchange is retried with backoff', async () => {
    startSync()
    await tick(0)
    await until(() => syncCalls.mock.calls.length >= 1, 'the first exchange')
    await settle()
    syncCalls.mockClear()
    syncCalls.mockImplementationOnce((async () => { throw new NetworkError() }) as never)
    await syncNow()
    expect(syncSnapshot().state).toBe('offline')
    expect(syncCalls).toHaveBeenCalledTimes(1)
    // Backoff: 1 s for the first failure (jitter fixed at 1.0), then the retry runs.
    await tick(1_100)
    await until(() => syncCalls.mock.calls.length === 2, 'the retry')
    await settle()
    expect(syncSnapshot().state).toBe('idle')
  })

  it('a timed-out request does not block the next exchange', async () => {
    syncCalls.mockImplementationOnce((async () => { throw new RequestTimeoutError() }) as never)
    await syncNow()
    expect(syncSnapshot().state).toBe('offline')
    await syncNow()
    expect(syncCalls).toHaveBeenCalledTimes(2)
    expect(syncSnapshot().state).toBe('idle')
  })

  it('syncs while navigator.onLine is stuck on false (Android WebView)', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    await createTask({ title: 'made on the phone' })
    expect(await db.outbox.count()).toBeGreaterThan(0)
    await syncNow()
    expect(syncCalls).toHaveBeenCalled()
    expect(syncSnapshot()).toMatchObject({ state: 'idle', pending: 0 })
    expect(await db.outbox.count()).toBe(0)
  })

  it('really offline: stays offline, keeps the change, and syncs without an online event', async () => {
    vi.stubGlobal('navigator', { onLine: false })
    await createTask({ title: 'made in a tunnel' })
    const queued = await db.outbox.count()
    syncCalls.mockImplementationOnce((async () => { throw new NetworkError() }) as never)
    startSync()
    await tick(300)
    await until(() => syncCalls.mock.calls.length >= 1, 'the first attempt')
    await settle()
    expect(syncSnapshot().state).toBe('offline')
    expect(await db.outbox.count()).toBe(queued)
    await tick(1_100)
    await until(() => syncCalls.mock.calls.length >= 2, 'the retry')
    await until(() => syncSnapshot().state === 'idle', 'the retry to finish')
    expect(syncSnapshot().pending).toBe(0)
    expect(await db.outbox.count()).toBe(0)
  })
})

describe('listeners (client-sync-robustness)', () => {
  it('stopSync removes the window and document listeners; starting again adds them once', async () => {
    const win = globalThis.window as unknown as EventTarget
    const doc = globalThis.document as unknown as EventTarget
    const added = { win: vi.spyOn(win, 'addEventListener'), doc: vi.spyOn(doc, 'addEventListener') }
    const removed = { win: vi.spyOn(win, 'removeEventListener'), doc: vi.spyOn(doc, 'removeEventListener') }
    startSync()
    startSync()
    expect(added.win).toHaveBeenCalledTimes(1)
    expect(added.doc).toHaveBeenCalledTimes(1)
    stopSync()
    expect(removed.win).toHaveBeenCalledWith('online', added.win.mock.calls[0][1])
    expect(removed.doc).toHaveBeenCalledWith('visibilitychange', added.doc.mock.calls[0][1])
    await settle()
    // A visibility change after stop no longer starts an exchange.
    syncCalls.mockClear()
    doc.dispatchEvent(new Event('visibilitychange'))
    await tick(1_000)
    expect(syncCalls).not.toHaveBeenCalled()
  })
})

describe('add at the top offline (add-position 2.3)', () => {
  it('two devices adding at the top offline converge on one order, both above the earlier tasks', async () => {
    const shared = [
      { id: 's1', entity: 'project', entityId: 'p1', field: 'name', value: 'Home', ts: 100, device: 'seed' },
      ...['old1', 'old2'].flatMap((t, i) => [
        { id: `${t}-a`, entity: 'task', entityId: t, field: 'title', value: t, ts: 101 + i, device: 'seed' },
        { id: `${t}-b`, entity: 'task', entityId: t, field: 'project_id', value: 'p1', ts: 101 + i, device: 'seed' },
        { id: `${t}-c`, entity: 'task', entityId: t, field: 'position', value: 1000 * (i + 1), ts: 101 + i, device: 'seed' },
      ]),
    ]
    const written: unknown[] = []
    for (const title of ['From A', 'From B']) {
      // Each device starts from the same synced state and adds offline (nothing is sent).
      useDatabase(`sync-top-${Date.now()}-${n++}`)
      resetDeviceId()
      await applyOps(shared as never)
      await createTask({ title, project_id: 'p1', placement: 'top' })
      written.push(...await db.outbox.toArray())
    }
    const orders: string[][] = []
    for (const ops of [[...shared, ...written], [...shared, ...[...written].reverse()]]) {
      useDatabase(`sync-top-merge-${Date.now()}-${n++}`)
      await applyOps(ops as never)
      orders.push((await db.tasks.toArray()).filter((t) => t.project_id === 'p1').sort(compareByPosition).map((t) => t.title))
    }
    expect(orders[0]).toEqual(orders[1])
    expect(orders[0].slice(2)).toEqual(['old1', 'old2'])
    expect([...orders[0].slice(0, 2)].sort()).toEqual(['From A', 'From B'])
  })
})

describe('default reminders offline (default-reminders 3.2)', () => {
  const seed = [
    { id: 'dr-t', entity: 'task', entityId: 'undated', field: 'title', value: 'Pay rent', ts: 100, device: 'seed' },
    { id: 'dr-p1', entity: 'user_prefs', entityId: 'me', field: 'reminder_default_timed', value: '-30', ts: 100, device: 'seed' },
  ]

  it('two devices scheduling the same task offline end with one default reminder, timed from the winning due', async () => {
    const written: unknown[] = []
    for (const date of ['2026-11-06', '2026-11-07']) {
      useDatabase(`sync-dr-${Date.now()}-${n++}`)
      resetDeviceId()
      await setMeta('userId', 'alice')
      await applyOps(seed as never)
      await mutate('task', 'undated', { due: { date, time: '15:00' } })
      written.push(...await db.outbox.toArray())
    }
    const states: string[] = []
    for (const ops of [[...seed, ...written], [...seed, ...[...written].reverse()]]) {
      useDatabase(`sync-dr-merge-${Date.now()}-${n++}`)
      await applyOps(ops as never)
      const reminders = (await db.reminders.toArray()).filter((r) => !r.deleted_at)
      expect(reminders).toHaveLength(1)
      const task = (await db.tasks.get('undated'))!
      const [y, m, d] = task.due!.date.split('-').map(Number)
      expect(reminders[0].fire_at).toBe(new Date(y, m - 1, d, 14, 30).getTime())
      states.push(JSON.stringify({ due: task.due, fire: reminders[0].fire_at, id: reminders[0].id }))
    }
    expect(states[0]).toBe(states[1])
  })

  it("a member scheduling a shared task gives no reminder to the other members", async () => {
    await setMeta('userId', 'bob')
    await db.memberships.put({ projectId: 'shared', role: 'editor', ownerId: 'alice', members: [] })
    await applyOps([
      ...seed,
      { id: 'dr-sp', entity: 'task', entityId: 'undated', field: 'project_id', value: 'shared', ts: 100, device: 'seed' },
    ] as never)
    // Alice's due op arrives; her reminder lives in her personal scope and never reaches Bob.
    const pulled = [{ id: 'dr-due', entity: 'task', entityId: 'undated', field: 'due', value: { date: '2026-11-06', time: '15:00' }, ts: 200, device: 'alice-phone' }]
    await applyOps(pulled as never)
    await followSharedDueChanges(pulled as never)
    expect(await db.reminders.count()).toBe(0)
  })
})

describe('upload batches keep an entity together (sync-batch-groups)', () => {
  type Sent = { entity: string; entityId: string; field: string }
  const requests = () => syncCalls.mock.calls.map((c) => (c as unknown as [string, number, Sent[]])[2])
  const queue = (entity: string, entityId: string, fields: string[], value: (f: string) => unknown = () => 'x') =>
    db.outbox.bulkAdd(fields.map((field, i) => ({ id: uuid(), entity, entityId, field, value: value(field), ts: 1000 + i, device: 'me' }) as never))
  const uuid = () => `op-${Math.random().toString(36).slice(2)}-${n++}`
  /** The requests that carried each entity. */
  const requestsOf = () => {
    const seen = new Map<string, Set<number>>()
    requests().forEach((ops, i) => ops.forEach((o) => {
      const k = `${o.entity}:${o.entityId}`
      seen.set(k, (seen.get(k) ?? new Set()).add(i))
    }))
    return seen
  }

  it('sends a new section of a shared project in one request across the batch size', async () => {
    for (let i = 0; i < 499; i++) await queue('task', `t${i}`, ['title'])
    await queue('section', 's1', ['name', 'project_id', 'position', 'created_at', 'deleted_at'], (f) => (f === 'project_id' ? 'p' : 1))
    await syncNow()
    const s1 = requestsOf().get('section:s1')
    expect(s1?.size).toBe(1)
    const req = requests()[[...(s1 as Set<number>)][0]]
    expect(req.filter((o) => o.entityId === 's1').map((o) => o.field)).toEqual(['name', 'project_id', 'position', 'created_at', 'deleted_at'])
    for (const ops of requests()) expect(ops.length).toBeLessThanOrEqual(1000)
    expect(await db.outbox.count()).toBe(0)
  })

  it('keeps every entity whole when the outbox holds more than 1,000 ops', async () => {
    for (let i = 0; i < 70; i++) await queue('task', `t${i}`, Array.from({ length: 17 }, (_, j) => (j === 16 ? 'project_id' : `f${j}`)), (f) => (f === 'project_id' ? 'p' : 1))
    await syncNow()
    expect(requests().flat()).toHaveLength(70 * 17)
    for (const ops of requests()) expect(ops.length).toBeLessThanOrEqual(1000)
    for (const [k, reqs] of requestsOf()) expect([k, reqs.size]).toEqual([k, 1])
  })

  type Wire = Sent & { id: string }
  const respond = (fn: (ops: Wire[], call: number) => Record<string, unknown> | Promise<Record<string, unknown>>) => {
    let call = 0
    syncCalls.mockImplementation((async (...args: unknown[]) => ({
      applied: 0, ops: [], cursor: serverCursor.value, hasMore: false, serverTime: Date.now(), ...(await fn(args[2] as Wire[], call++)),
    })) as never)
  }
  const ids = (ops: Wire[]) => ops.map((o) => o.id)

  it('plans again after a clock refusal, so the restamped ops go next', async () => {
    for (let i = 0; i < 600; i++) await queue('task', `t${i}`, ['title'])
    let refused: string[] = []
    respond((ops, call) => {
      if (call !== 0) return {}
      refused = ids(ops).slice(0, 50)
      return { rejected: refused.map((id) => ({ id, reason: 'clock_skew', serverTime: Date.now() })) }
    })
    await syncNow()
    // The plan was 500 + 100; after the refusal the 100 and the 50 restamped share the next request.
    expect(requests().map((ops) => ops.length)).toEqual([500, 150])
    expect(ids(requests()[1] as Wire[])).toEqual(expect.arrayContaining(refused))
    expect(await db.outbox.count()).toBe(0)
  })

  it('plans again after a restore re-seed', async () => {
    await applyOps([{ id: 'r1', entity: 'project', entityId: 'p1', field: 'name', value: 'Home', ts: 100, device: 'devA' }])
    await setMeta('generation', 'gen-before')
    await setMeta(UNKNOWN_KINDS_META, {})
    await setMeta('cursor', 42)
    for (let i = 0; i < 600; i++) await queue('task', `t${i}`, ['title'])
    respond(() => ({ generation: 'gen-after' }))
    await syncNow()
    const reqs = requests()
    expect(reqs[0]).toHaveLength(500)
    // The 100 still waiting and the re-seeded project go in one new plan.
    expect(reqs[1].map((o) => `${o.entity}:${o.entityId}`)).toEqual(expect.arrayContaining(['task:t599', 'project:p1']))
    expect(await db.outbox.count()).toBe(0)
  })

  it('skips planned rows removed before they are sent and sends rows queued meanwhile', async () => {
    for (let i = 0; i < 600; i++) await queue('task', `t${i}`, ['title'])
    respond(async (_ops, call) => {
      if (call === 0) {
        await db.outbox.filter((o) => o.entityId === 't550').delete()
        await queue('task', 'late', ['title'])
      }
      return {}
    })
    await syncNow()
    const sent = requests().flat().map((o) => o.entityId)
    expect(sent).not.toContain('t550')
    expect(sent).toContain('late')
    expect(sent.filter((id) => id === 't599')).toHaveLength(1)
    expect(await db.outbox.count()).toBe(0)
  })

  it('ends when a server limit refuses every request', async () => {
    for (let i = 0; i < 1200; i++) await queue('task', `t${i}`, ['title'])
    respond((ops) => ({ rejected: ids(ops).map((id) => ({ id, reason: 'limit_storage' })) }))
    const reads = vi.spyOn(db.outbox, 'orderBy')
    await syncNow()
    // One plan for the whole outbox: a limit refusal does not read it again.
    expect(reads.mock.calls.filter(([index]) => index === 'local')).toHaveLength(1)
    expect(requests().map((ops) => ops.length)).toEqual([500, 500, 200])
    expect(await db.outbox.count()).toBe(0)
    expect(syncSnapshot().state).toBe('limited')
  })

  it('sends an entity with more than 1,000 queued ops with its project_id in the first request', async () => {
    await queue('note', 'n1', [...Array.from({ length: 1199 }, (_, j) => `appends.a${j}`), 'project_id'], (f) => (f === 'project_id' ? 'p' : 'line'))
    await syncNow()
    const reqs = requests().filter((ops) => ops.length > 0)
    expect(reqs.map((ops) => ops.length)).toEqual([1000, 200])
    expect(reqs[0].some((o) => o.field === 'project_id')).toBe(true)
  })
})
