// @vitest-environment happy-dom
// The person's other apps at the foot of the sidebar (OpenSpec change your-apps).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { appsValue } from '../lib/apps'
import { db } from '../lib/db'
import { mutate, resetDeviceId } from '../lib/ops'
import type { User } from '../lib/types'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { render, waitFor } from '../ui/test-utils'
import { SidebarFooter } from './SidebarFooter'

const user = { id: 'u1', email: 'a@example.com', name: 'Ada', role: 'owner', created_at: 0 } as unknown as User
const save = (...list: [string, string][]) => mutate('user_prefs', USER_PREFS_ID, { apps: appsValue(list.map(([app, url]) => ({ app, url, by: '' }))) })
const footer = (collapsed = false) => render(<SidebarFooter route={{ view: 'inbox' }} user={user} collapsed={collapsed} />)
const links = () => [...document.querySelectorAll<HTMLAnchorElement>('[data-your-apps] a')]

beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 404 })))
})

describe('your apps', () => {
  it.each([false, true])('are links in a landmark above the account row, named and without words (rail: %s)', async (rail) => {
    await save(['read', 'https://read.example.com'], ['family', 'https://family.example.com/'])
    const r = await footer(rail)
    await waitFor(() => links().length === 2, 'both apps')
    const nav = r.container.querySelector('nav')!
    expect(nav.getAttribute('aria-label')).toBe('Your apps')
    expect(nav.textContent).toBe('')
    expect(nav.compareDocumentPosition(r.container.querySelector('[data-footer-icons]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(links().map((a) => [a.getAttribute('aria-label'), a.getAttribute('data-tip'), a.getAttribute('href'), a.getAttribute('target'), a.getAttribute('referrerpolicy')])).toEqual([
      ['OpenTodo Family', 'OpenTodo Family', 'https://family.example.com', null, 'no-referrer'],
      ['OpenTodo Read', 'OpenTodo Read', 'https://read.example.com', null, 'no-referrer'],
    ])
  })

  it('OpenTodo alone: no row; a dangerous address gives none either, and an app that arrives by sync shows at once', async () => {
    await save(['read', 'javascript:alert(1)'])
    const r = await footer()
    await waitFor(() => !!r.container.querySelector('[data-account-menu]'), 'the footer')
    expect(r.container.querySelector('[data-your-apps]')).toBeNull()
    await save(['read', 'https://read.example.com'])
    await waitFor(() => links().length === 1, 'Read')
  })
})
