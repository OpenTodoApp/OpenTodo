// Open tabs after a server upgrade (OpenSpec change client-sync-robustness).
import Dexie from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { dismissWorkerChange, logUnhandledRejections, resetAppUpdate, updateReason, useWorkerChanged, watchAppUpdates } from './appUpdate'
import { databaseOutdated, db, requestPersistentStorage, useDatabase } from './db'

function fakeWindow() {
  const target = new EventTarget()
  return Object.assign(target, { location: { reload: vi.fn() } })
}

function fakeServiceWorker(controller: unknown) {
  return Object.assign(new EventTarget(), { controller }) as unknown as Pick<ServiceWorkerContainer, 'addEventListener' | 'controller' | 'dispatchEvent'>
}

const store = new Map<string, string>()
beforeEach(() => {
  store.clear()
  resetAppUpdate()
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) })
})
afterEach(() => vi.unstubAllGlobals())

describe('a chunk of the previous release is gone', () => {
  it('reloads once, and asks instead of reloading again right after', () => {
    const win = fakeWindow()
    let now = 1_000_000
    watchAppUpdates(win, undefined, () => now)
    const first = new Event('vite:preloadError', { cancelable: true })
    win.dispatchEvent(first)
    expect(win.location.reload).toHaveBeenCalledTimes(1)
    expect(first.defaultPrevented).toBe(true)
    // The reloaded page still misses a chunk five seconds later: no loop.
    now += 5_000
    const second = new Event('vite:preloadError', { cancelable: true })
    win.dispatchEvent(second)
    expect(win.location.reload).toHaveBeenCalledTimes(1)
    expect(second.defaultPrevented).toBe(false)
    expect(updateReason()).toBe('release')
  })

  it('offline, neither reloads nor asks: the chunk is not gone, the network is', () => {
    const win = fakeWindow()
    watchAppUpdates(win, undefined, () => 1_000_000, () => false)
    const ev = new Event('vite:preloadError', { cancelable: true })
    win.dispatchEvent(ev)
    expect(win.location.reload).not.toHaveBeenCalled()
    expect(ev.defaultPrevented).toBe(false)
    expect(updateReason()).toBeNull()
  })

  it('while the page is leaving, neither reloads nor asks: the browser dropped the chunk', () => {
    const win = fakeWindow()
    let now = 1_000_000
    watchAppUpdates(win, undefined, () => now)
    win.dispatchEvent(new Event('beforeunload'))
    now += 500
    const dropped = new Event('vite:preloadError', { cancelable: true })
    win.dispatchEvent(dropped)
    expect(win.location.reload).not.toHaveBeenCalled()
    expect(dropped.defaultPrevented).toBe(false)
    expect(updateReason()).toBeNull()
    // The page stayed after all, such as after a download: a missing chunk counts again.
    now += 10_000
    win.dispatchEvent(new Event('vite:preloadError', { cancelable: true }))
    expect(win.location.reload).toHaveBeenCalledTimes(1)
  })
})

describe('a new service worker takes over', () => {
  it('asks the worker, which says ready only when it installed a new version (signed-web-app)', () => {
    const win = fakeWindow()
    const sent: unknown[] = []
    const sw = fakeServiceWorker({ postMessage: (m: unknown) => sent.push(m) })
    watchAppUpdates(win, sw)
    expect(sent).toEqual([{ type: 'opentodo-app', check: true }])
    sw.dispatchEvent(new Event('controllerchange'))
    expect(sent).toHaveLength(2)
    expect(updateReason()).toBeNull()
    sw.dispatchEvent(Object.assign(new Event('message'), { data: { type: 'opentodo-app', state: 'ready', version: '1.4.0' } }))
    expect(updateReason()).toBe('release')
    expect(win.location.reload).not.toHaveBeenCalled()
  })
})

describe('a changed service worker (signed-web-app D8)', () => {
  /** Whether the page shows the changed-worker warning, as a component reads it. */
  const currentWorkerChange = () => renderToStaticMarkup(createElement(() => String(useWorkerChanged()))) === 'true'
  const settle = () => new Promise((r) => setTimeout(r, 0))

  it('compares when a new worker takes control, and warns only when the comparison says so', async () => {
    const compare = vi.fn(async () => false)
    const sw = fakeServiceWorker({ postMessage: () => undefined })
    watchAppUpdates(fakeWindow(), sw, Date.now, () => true, compare)
    expect(compare).not.toHaveBeenCalled()
    sw.dispatchEvent(new Event('controllerchange'))
    await settle()
    expect(compare).toHaveBeenCalledOnce()
    expect(currentWorkerChange()).toBe(false)
    compare.mockResolvedValue(true)
    sw.dispatchEvent(new Event('controllerchange'))
    await settle()
    expect(currentWorkerChange()).toBe(true)
    dismissWorkerChange()
    expect(currentWorkerChange()).toBe(false)
  })

  it('a comparison that fails warns about nothing', async () => {
    const sw = fakeServiceWorker({ postMessage: () => undefined })
    watchAppUpdates(fakeWindow(), sw, Date.now, () => true, async () => { throw new Error('chunk failed') })
    sw.dispatchEvent(new Event('controllerchange'))
    await settle()
    expect(currentWorkerChange()).toBe(false)
  })
})

describe('a newer tab upgrades the database', () => {
  it('this tab closes its connection and asks to reload', async () => {
    const name = `upgrade-${Date.now()}`
    useDatabase(name)
    watchAppUpdates(fakeWindow(), undefined)
    await db.open()
    const newer = new Dexie(name)
    newer.version(db.verno + 1).stores({ extra: 'id' })
    await newer.open()
    expect(databaseOutdated()).toBe(true)
    expect(db.isOpen()).toBe(false)
    expect(updateReason()).toBe('database')
    newer.close()
  })
})

describe('persistent storage', () => {
  it('is requested once and the answer is passed on', async () => {
    const persist = vi.fn(async () => true)
    vi.stubGlobal('navigator', { storage: { persisted: async () => false, persist } })
    expect(await requestPersistentStorage()).toBe(true)
    expect(persist).toHaveBeenCalledTimes(1)
  })

  it('a browser without the API, or one that throws, changes nothing', async () => {
    vi.stubGlobal('navigator', {})
    expect(await requestPersistentStorage()).toBe(false)
    vi.stubGlobal('navigator', { storage: { persist: async () => { throw new Error('denied') } } })
    expect(await requestPersistentStorage()).toBe(false)
  })
})

describe('unhandled rejections', () => {
  it('are logged', () => {
    const win = new EventTarget()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    logUnhandledRejections(win as unknown as Window)
    const ev = Object.assign(new Event('unhandledrejection'), { reason: new Error('lost write') })
    win.dispatchEvent(ev)
    expect(log).toHaveBeenCalledWith('OpenTodo: unhandled rejection', ev.reason)
    log.mockRestore()
  })
})
