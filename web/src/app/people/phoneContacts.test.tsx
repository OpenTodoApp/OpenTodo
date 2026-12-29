// @vitest-environment happy-dom
// "Sync with phone" (OpenSpec change people-on-phone): who may connect one, and what they get.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../../lib/api'
import type { AppPassword, CaldavSetting, User } from '../../lib/types'
import { click, render, waitFor } from '../../ui/test-utils'
import { PhoneContacts } from './PhoneContacts'

afterEach(() => vi.restoreAllMocks())

const pw = (over: Partial<AppPassword>): AppPassword => ({ id: 'a1', name: 'Pixel', createdAt: 1, lastUsedAt: null, revokedAt: null, contacts: true, ...over })

async function open(role: User['role'], over: Partial<CaldavSetting> = {}, phones: AppPassword[] = []) {
  vi.spyOn(api, 'me').mockResolvedValue({ user: { id: 'u1', email: 'me@example.com', name: 'Me', role } } as Awaited<ReturnType<typeof api.me>>)
  vi.spyOn(api.caldavSwitch, 'get').mockResolvedValue({ enabled: false, url: 'https://todo.example.com/dav/', secure: true, ...over })
  vi.spyOn(api, 'listAppPasswords').mockResolvedValue({ appPasswords: phones })
  const put = vi.spyOn(api.caldavSwitch, 'put').mockResolvedValue({ enabled: true, url: 'https://todo.example.com/dav/', secure: true })
  const create = vi.spyOn(api, 'createContactsPassword').mockResolvedValue({ appPassword: pw({ id: 'a2' }), secret: 'otap_shown_once' })
  const r = await render(<PhoneContacts onClose={() => {}} />)
  const dialog = () => document.querySelector<HTMLElement>('[data-testid="phone-contacts"]')!
  return { r, dialog, put, create }
}

describe('Sync with phone', () => {
  it('turns the server’s switch on for its owner and shows what to type on the phone', async () => {
    const { r, dialog, put, create } = await open('owner')
    await waitFor(() => !!dialog()?.querySelector('[data-connect]'), 'the choice')
    await click(dialog().querySelector('[data-connect="iphone"]')!)
    await waitFor(() => !!dialog().textContent?.includes('otap_shown_once'), 'the password')
    expect(put).toHaveBeenCalledWith(true)
    expect(create).toHaveBeenCalledWith('iPhone')
    for (const x of ['https://todo.example.com/dav/', 'me@example.com', 'Add CardDAV Account']) expect(dialog().textContent).toContain(x)
    await r.unmount()
  })

  it('leaves the switch to the owner, and is not there for an encrypted account', async () => {
    const member = await open('member')
    await waitFor(() => !!member.dialog()?.textContent?.includes('owner'), 'whom to ask')
    expect(member.dialog().querySelector('[data-connect]')).toBeNull()
    await member.r.unmount()
    const encrypted = await open('owner', { enabled: true, encryption: true })
    await waitFor(() => !!encrypted.dialog()?.textContent?.includes('end-to-end'), 'why not')
    expect(encrypted.dialog().querySelector('[data-connect]')).toBeNull()
    await encrypted.r.unmount()
  })

  it('lists the connected phones only, and disconnects one', async () => {
    const { r, dialog } = await open('owner', { enabled: true }, [pw({}), pw({ id: 'c', name: 'Calendar', contacts: false }), pw({ id: 'r', name: 'Lost', revokedAt: 2 })])
    const revoke = vi.spyOn(api, 'revokeAppPassword').mockResolvedValue(undefined)
    await waitFor(() => !!dialog()?.querySelector('[data-phones]'), 'the phones')
    expect(dialog().querySelector('[data-phones]')!.textContent).toContain('PixelNot connected yet')
    await click(dialog().querySelector('button[aria-label="Disconnect Pixel"]')!)
    await waitFor(() => [...document.querySelectorAll('button')].filter((b) => b.textContent === 'Disconnect').length > 1, 'the question')
    await click([...document.querySelectorAll('button')].findLast((b) => b.textContent === 'Disconnect')!)
    await waitFor(() => revoke.mock.calls.length === 1, 'revoked')
    expect(revoke).toHaveBeenCalledWith('a1')
    await r.unmount()
  })
})
