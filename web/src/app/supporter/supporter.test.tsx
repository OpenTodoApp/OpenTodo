// @vitest-environment happy-dom
// The supporter's badge in the app (OpenSpec change supporting-member).
import 'fake-indexeddb/auto'
import { act as reactAct } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { setDemo } from '../../lib/demoState'
import { createTask, mutate, resetDeviceId, updateTask } from '../../lib/ops'
import { logicalToday } from '../../lib/dates'
import { setSupporterKey } from '../../lib/supporterKey'
import type { User } from '../../lib/types'
import { USER_PREFS_ID } from '../../lib/userPrefs'
import { render, waitFor } from '../../ui/test-utils'
import { SidebarFooter } from '../SidebarFooter'
import { EmptyState } from '../task-list/ListChrome'
import SetupBadgeConsent from './BadgeConsent'
import SupportCard from './SupportCard'
import SupporterArrival from './SupporterArrival'

const KEY = `OT1.${btoa(JSON.stringify({ a: 'x', y: 2026, d: '2026-12-28', s: ['first'] })).replace(/=+$/, '')}.c2ln`
const user = { id: 'u1', email: 'a@example.com', name: 'Ada Lovelace', role: 'owner', createdAt: 0 } as User
const q = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)
const click = (s: string) => reactAct(async () => { q(s)!.click() })
const prefs = () => db.userPrefs.get(USER_PREFS_ID)
let calls: [string, string, unknown][]
let answer: (method: string) => Response

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  setDemo(null)
  setSupporterKey(null)
  delete (window as { opentodoShell?: unknown }).opentodoShell
  calls = []
  answer = (method) => json(method === 'PUT' ? { year: 2026, day: '2026-12-28', stamps: [] } : { account: 'code' })
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    calls.push([method, String(url), init?.body ? JSON.parse(String(init.body)) : undefined])
    return String(url).includes('/supporter') ? answer(method) : json({}, 404)
  }))
})

describe('Support OpenTodo in Settings', () => {
  it('is off until the person says so, then one button that opens the page on a press', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    await render(<SupportCard user={user} />)
    await waitFor(() => !!q('[data-supporter-consent]'), 'the switch')
    expect(q('[data-supporter-consent] [role=switch]')!.getAttribute('aria-checked')).toBe('false')
    expect(q('[data-supporter-start]') ?? q('#supporter-key')).toBeNull()
    expect(q('[data-welcome-coffee]')).not.toBeNull()
    await click('[data-supporter-consent] [role=switch]')
    await waitFor(() => !!q('[data-supporter-start]'), 'the button')
    expect((await prefs())!.supporter_page).toBe('on')
    expect(open).not.toHaveBeenCalled()
    // Its address is nowhere on the page: a browser may look up the host of a link it shows.
    expect(document.querySelector('[href*="badges."], [src*="badges."], link[rel]')).toBeNull()
    await click('[data-supporter-start]')
    expect(open.mock.calls).toEqual([[expect.stringMatching(/^https:\/\/badges\.open-todo\.app\/#from=/), '_blank', 'noopener,noreferrer']])
    expect(document.querySelectorAll('[data-supporter-start], [data-welcome-coffee], [data-welcome-sponsors]')).toHaveLength(1)
    expect(q('#supporter-key')).not.toBeNull()
  })

  it.each([['this version trusts no key', () => json({ account: '' })], ['the server is unreachable', () => { throw new TypeError('offline') }]])('keeps the two plain links while %s', async (_, a) => {
    answer = a
    await render(<SupportCard user={user} />)
    await waitFor(() => !!q('[data-welcome-coffee]'), 'the links')
    expect(q('[data-welcome-sponsors]')).not.toBeNull()
    expect(q('[data-supporter-start]') ?? q('#supporter-key')).toBeNull()
  })

  it('a demo asks nothing and shows the plain links', async () => {
    setDemo({ enabled: true } as never)
    await render(<SupportCard user={user} />)
    await waitFor(() => !!q('[data-welcome-coffee]'), 'the links')
    expect(calls).toEqual([])
  })

  it('a native shell shows no way to pay, and a badge added elsewhere', async () => {
    ;(window as { opentodoShell?: unknown }).opentodoShell = { platform: 'ios', app: '9.9.9', bridge: 1, capabilities: [] }
    const r = await render(<SupportCard user={user} />)
    expect(r.container.textContent).toBe('')
    await reactAct(() => mutate('user_prefs', USER_PREFS_ID, { supporter: KEY }))
    await waitFor(() => r.container.textContent!.includes('Supporting member since 2026'), 'the badge')
    expect(calls).toEqual([])
  })
})

describe('nothing by itself', () => {
  it('no screen of the badge asks anything outside the own server, with the choice off or on', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    for (const supporter_page of ['', 'on']) {
      await mutate('user_prefs', USER_PREFS_ID, { supporter_page, supporter: '' })
      const views = [await render(<SetupBadgeConsent />), await render(<SupportCard user={user} />), await render(<SidebarFooter route={{ view: 'inbox' }} user={user} collapsed={false} />)]
      await waitFor(() => document.querySelectorAll('[data-supporter-consent]').length === 2, 'both switches')
      await reactAct(() => mutate('user_prefs', USER_PREFS_ID, { supporter: KEY }))
      await waitFor(() => !!q('[data-supporter-worn]') && !!q('[data-supporter-album]'), 'the badge')
      await click('[data-supporter-album]')
      await waitFor(() => !!q('[data-supporter-stamp]'), 'the album')
      for (const v of views) await v.unmount()
    }
    expect(calls.length).toBeGreaterThan(0)
    expect(calls.filter(([, url]) => !url.startsWith('/api/v1/'))).toEqual([])
    expect(open).not.toHaveBeenCalled()
  })
})

describe('the arrival', () => {
  it('adds the badge when the letter is opened, not before', async () => {
    setSupporterKey(KEY)
    await render(<SupporterArrival name={user.name} />)
    expect(document.body.textContent).toContain('You have mail, Ada')
    expect(calls).toEqual([])
    await click('[data-supporter-open]')
    await waitFor(() => !!q('article'), 'the letter')
    expect(calls).toEqual([['PUT', '/api/v1/supporter', { key: KEY }]])
    expect(q('article')!.lang).toBe('en')
    expect(q('article')!.textContent).toContain('Dear Ada,')
  })

  it('closing the envelope sends nothing and forgets the key', async () => {
    setSupporterKey(KEY)
    await render(<SupporterArrival name={user.name} />)
    await click('[role="dialog"] button[aria-label="Close"]')
    await waitFor(() => !q('[role="dialog"]'), 'closed')
    expect(calls).toEqual([])
    expect(sessionStorage.length).toBe(0)
  })

  it('a refusal says why and keeps the envelope', async () => {
    answer = () => json({ error: { code: 'supporter_other_account', message: 'made for another account' } }, 400)
    setSupporterKey(KEY)
    await render(<SupporterArrival name={user.name} />)
    await click('[data-supporter-open]')
    await waitFor(() => document.body.textContent!.includes('another account'), 'the reason')
    expect(q('article')).toBeNull()
    expect(q('[data-supporter-open]')).not.toBeNull()
  })
})

describe('the stamp', () => {
  it('sits in the account row, opens the album, and the choice syncs', async () => {
    await mutate('user_prefs', USER_PREFS_ID, { supporter: KEY })
    await render(<SidebarFooter route={{ view: 'inbox' }} user={user} collapsed={false} />)
    await waitFor(() => !!q('[data-supporter-worn]'), 'the stamp')
    await click('[data-supporter-worn]')
    await waitFor(() => !!q('[data-supporter-stamp="first"]'), 'the album')
    await click('[data-supporter-stamp="first"]')
    await waitFor(() => q('[data-supporter-stamp="first"]')!.getAttribute('aria-pressed') === 'true', 'the choice')
    expect(JSON.parse((await prefs())!.supporter_look!)).toEqual({ stamp: 'first' })
    await reactAct(() => mutate('user_prefs', USER_PREFS_ID, { supporter_look: '{"name":false}' }))
    await waitFor(() => !q('[data-supporter-worn]'), 'hidden')
  })
})

describe('the postmark on a finished day', () => {
  const finish = async () => {
    const id = await createTask({ title: 'Water the plants', due: { date: logicalToday() } } as never)
    await updateTask(id as never, { completed_at: Date.now() })
  }

  it('shows once something was completed today, and only then', async () => {
    await mutate('user_prefs', USER_PREFS_ID, { supporter: KEY })
    await render(<EmptyState view="today" />)
    await waitFor(() => !!q('[data-illustration-slot]'), 'the drawing')
    expect(q('[data-finished-day]')).toBeNull()
    await reactAct(finish)
    await waitFor(() => !!q('[data-finished-day]'), 'the postmark')
    expect(q('[data-finished-day]')!.getAttribute('aria-hidden')).toBe('true')
    expect(document.body.textContent).toContain('Nothing due today.')
    await reactAct(() => mutate('user_prefs', USER_PREFS_ID, { supporter_look: '{"days":false}' }))
    await waitFor(() => !q('[data-finished-day]'), 'turned off')
  })

  it('never shows without the badge', async () => {
    await finish()
    await render(<EmptyState view="today" />)
    await waitFor(() => !!q('[data-illustration-slot]'), 'the drawing')
    expect(q('[data-finished-day]')).toBeNull()
  })
})
