// @vitest-environment happy-dom
// The settings panels that read one server answer through useLoaded: a read that
// cannot reach the server says so without retrying, an action that cannot marks
// the panel unreachable, and a refusal shows its own text.
import 'fake-indexeddb/auto'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../lib/db'
import type { SmtpSettings, User } from '../lib/types'
import { click, render, waitFor } from '../ui/test-utils'
import { AssistantsPanel } from './AssistantsPanel'
import { CalendarFeedsPanel } from './CalendarFeedsPanel'
import { InviteLinksSection } from './InviteLinksSection'
import { MembersPanel } from './MembersPanel'
import { OutgoingEmailPanel } from './OutgoingEmailPanel'
import { PublicLinksSection } from './PublicLinksSection'
import { UsersPanel } from './UsersPanel'
import { WebhooksPanel } from './WebhooksPanel'

const owner: User = { id: 'u1', email: 'ada@example.com', name: 'Ada', role: 'owner', createdAt: 1 }
const smtp: SmtpSettings = { configured: false, host: '', port: 0, security: '', username: '', passwordSet: false, from: '', managedBy: {}, lastTest: null }
// The requests each panel sends at once; Webhooks and Assistants read two things side by side.
const panels: [string, ReactNode, string, number][] = [
  ['Members', <MembersPanel />, 'Offline: invitations live on the server', 1],
  ['InviteLinks', <InviteLinksSection projectId="p1" myRole="owner" />, 'You are offline. Invite links live on the server', 1],
  ['PublicLinks', <PublicLinksSection projectId="p1" />, 'You are offline. Public links live on the server', 1],
  ['Users', <UsersPanel user={owner} />, 'Offline: user administration needs a connection', 1],
  ['OutgoingEmail', <OutgoingEmailPanel />, 'Outgoing email settings need a connection', 1],
  ['Webhooks', <WebhooksPanel isOwner />, 'Offline: changing or testing webhooks needs a connection', 2],
  ['CalendarFeeds', <CalendarFeedsPanel isOwner />, 'Changing calendar feeds needs a connection', 1],
  ['Assistants', <AssistantsPanel isOwner />, 'Offline: these settings live on the server', 2],
]
const unreachable = () => vi.fn(async (): Promise<Response> => { throw new TypeError('Failed to fetch') })
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(async () => {
  await db.delete()
  await db.open()
})
afterEach(() => vi.unstubAllGlobals())

describe('server unreachable panels', () => {
  it.each(panels)('%s says the server is unreachable after its first requests', async (_name, ui, text, requests) => {
    const fetch = unreachable()
    vi.stubGlobal('fetch', fetch)
    const r = await render(ui)
    await waitFor(() => r.container.textContent?.includes(text) ?? false, text)
    expect(fetch).toHaveBeenCalledTimes(requests)
    await r.unmount()
  })

  it('an action that cannot reach the server marks the panel unreachable', async () => {
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'GET' && url.endsWith('/settings/smtp')) return json(200, { ...smtp, configured: true, host: 'smtp.example.com' })
      throw new TypeError('Failed to fetch')
    })
    vi.stubGlobal('fetch', fetch)
    const r = await render(<OutgoingEmailPanel />)
    const send = () => [...r.container.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Send test email')
    await waitFor(() => !!send(), 'the test button')
    expect(r.container.textContent).not.toContain('need a connection')
    await click(send()!)
    await waitFor(() => r.container.textContent?.includes('Outgoing email settings need a connection') ?? false, 'unreachable')
    await r.unmount()
  })

  it('a refused read shows its text and not the offline note', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(403, { error: { code: 'forbidden', message: 'no' } })))
    const r = await render(<UsersPanel user={owner} />)
    await waitFor(() => r.container.textContent?.includes('Your role does not allow this action.') ?? false, 'the refusal')
    expect(r.container.textContent).not.toContain('Offline:')
    await r.unmount()
  })
})
