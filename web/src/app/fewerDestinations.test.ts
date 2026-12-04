// @vitest-environment happy-dom
// Fewer destinations (OpenSpec change fewer-destinations): the folded places' addresses
// open their replacements, and stored preferences or pins that name a removed place fall
// back cleanly, with nothing rewritten. The registry keeps no key for a removed place.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { applyOps, resetDeviceId } from '../lib/ops'
import { db, setMeta, useDatabase } from '../lib/db'
import { readAppearance } from '../lib/appearance'
import { readCalendarMode, rememberCalendarMode } from '../lib/calendarMode'
import { favouritesOf, isFavourite, pin, unpin } from '../lib/favourites'
import { lastList, LAST_LIST_KEY } from '../lib/lastList'
import { SHORTCUTS } from '../lib/shortcuts'
import { resolveStartView, setStartView } from '../lib/views'
import type { Op } from '../lib/types'
import { ANYTIME_FIRST_KEY, canonicalPath, parseRoute, routePath } from './router'

let n = 0
beforeEach(() => {
  useDatabase(`fewer-destinations-${Date.now()}-${n++}`)
  resetDeviceId()
  localStorage.clear()
})

const prefsOp = (field: string, value: string): Op => ({ id: `o-${field}`, entity: 'user_prefs', entityId: 'me', field, value, ts: 5, device: 'older' } as Op)
const shown = async () => favouritesOf(await db.userPrefs.get('me'), { projects: [], labels: [], views: [] }).map((f) => `${f.kind}:${f.id}`)

describe('addresses of folded places', () => {
  it('Next opens Anytime by First task per project; the Loop home and the Daily check open Today; Year opens Month on its date', () => {
    expect(parseRoute('/next')).toEqual({ view: 'anytime', first: true })
    expect(canonicalPath('/next')).toBe('/anytime/first')
    expect(parseRoute('/loop')).toEqual({ view: 'today' })
    expect(canonicalPath('/loop/clarify')).toBe('/today')
    expect(canonicalPath('/review/daily')).toBe('/today')
    expect(canonicalPath('/review/close')).toBeNull()
    expect(canonicalPath('/year')).toBe('/month')
    expect(canonicalPath('/year/2026-11-18')).toBe('/month/2026-11-18')
  })

  it('Waiting, Someday and Assigned to me keep their addresses', () => {
    for (const view of ['waiting', 'someday', 'assigned'] as const) {
      expect(parseRoute(`/${view}`)).toEqual({ view })
      expect(canonicalPath(`/${view}`)).toBeNull()
    }
  })

  it('Anytime remembers First task per project on the device; an explicit choice wins', () => {
    expect(routePath({ view: 'anytime' })).toBe('/anytime')
    localStorage.setItem(ANYTIME_FIRST_KEY, 'first')
    expect(routePath({ view: 'anytime' })).toBe('/anytime/first')
    expect(routePath({ view: 'anytime', first: false })).toBe('/anytime')
    expect(parseRoute('/anytime')).toEqual({ view: 'anytime' })
  })
})

describe('stored values that name a removed place', () => {
  it('a start view of the Loop home or Next opens Today or Anytime, and the stored value is kept', async () => {
    await setStartView('loop' as never)
    expect(await resolveStartView()).toEqual({ kind: 'builtin', view: 'today', removed: false })
    await setStartView('next' as never)
    expect(await resolveStartView()).toEqual({ kind: 'builtin', view: 'anytime', removed: false })
    expect(await db.meta.get('startView')).toMatchObject({ value: 'next' })
  })

  it('a Last used list of Next, the Loop home or the Year reopens its replacement', async () => {
    await setMeta(LAST_LIST_KEY, { view: 'loop' })
    expect(await lastList()).toEqual({ view: 'today' })
    await setMeta(LAST_LIST_KEY, { view: 'next' })
    expect(await lastList()).toEqual({ view: 'anytime' })
    await setMeta(LAST_LIST_KEY, { view: 'year' })
    expect(await lastList()).toEqual({ view: 'month' })
  })

  it('a device whose calendar range was Year opens Month', () => {
    localStorage.setItem('ot.calendar.mode', 'year')
    expect(readCalendarMode()).toBe('month')
    rememberCalendarMode('quarter')
    expect(readCalendarMode()).toBe('quarter')
  })

  it('promotions of removed destinations are ignored and kept; a promoted built-in view is a favourite until unpinned', async () => {
    await applyOps([prefsOp('sidebar_destinations', 'loop,next,anytime,waiting,someday,trash')])
    const row = await db.userPrefs.get('me')
    expect(readAppearance(row).sidebar).toEqual(['trash'])
    expect(await shown()).toEqual(['list:waiting', 'list:someday'])
    expect(isFavourite(row, 'list', 'someday')).toBe(true)
    expect(await db.outbox.count()).toBe(0)
    await unpin('list', 'someday')
    expect((await db.userPrefs.get('me'))?.sidebar_destinations).toBe('loop,next,anytime,waiting,trash')
    expect(await shown()).toEqual(['list:waiting'])
  })

  it('a pinned built-in view is one favourites entry; an unknown built-in id is kept and not shown', async () => {
    await applyOps([prefsOp('favourites', 'list:hologram')])
    await pin('list', 'waiting')
    expect((await db.userPrefs.get('me'))?.favourites).toBe('list:hologram,list:waiting')
    expect(await shown()).toEqual(['list:waiting'])
    await unpin('list', 'waiting')
    expect((await db.userPrefs.get('me'))?.favourites).toBe('list:hologram')
  })
})

describe('the shortcut registry', () => {
  it('has no key for a removed place, and `f` on Today', () => {
    const ids = new Set(SHORTCUTS.map((s) => s.id))
    for (const gone of ['go.next', 'go.loop', 'go.daily', 'go.year', 'review.focus']) expect(ids.has(gone), gone).toBe(false)
    expect([...ids].filter((id) => id.startsWith('year.'))).toEqual([])
    expect(SHORTCUTS.find((s) => s.id === 'today.focus')).toMatchObject({ keys: ['f'], scope: 'view', views: ['today'] })
  })
})
