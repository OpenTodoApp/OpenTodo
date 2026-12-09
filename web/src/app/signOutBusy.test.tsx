// @vitest-environment happy-dom
// Sign-out feedback (oidc-login "Logout behaviour"): the confirmation stays open with a
// busy Sign out button until sign-out has finished, and a second sign-out while one
// runs joins it, so the provider end-session redirect is not skipped.
import { describe, expect, it, vi } from 'vitest'
import { useDatabase } from '../lib/db'
import { click, flush, render, waitFor } from '../ui/test-utils'
import { useSignOut } from './signOut'
import { SignOutDialog } from './SignOutDialog'

const gate = vi.hoisted(() => ({ release: (): void => undefined }))
const api = vi.hoisted(() => ({
  logout: vi.fn(() => new Promise<{ redirect?: string }>((resolve) => {
    gate.release = () => resolve({ redirect: 'https://idp.example/end-session' })
  })),
}))
vi.mock('../lib/api', async (orig) => ({ ...(await orig<typeof import('../lib/api')>()), api }))
vi.mock('../lib/push', async (orig) => ({ ...(await orig<typeof import('../lib/push')>()), unsubscribeOnSignOut: async () => undefined }))
vi.mock('../lib/sync', async (orig) => ({ ...(await orig<typeof import('../lib/sync')>()), syncNow: async () => undefined }))

function Harness({ onSecond }: { onSecond: (signOut: () => Promise<void>) => void }) {
  const signOut = useSignOut(async () => undefined)
  onSecond(signOut)
  return <SignOutDialog onConfirm={signOut} onCancel={() => undefined} />
}

describe('sign-out feedback', () => {
  it('keeps the confirmation busy until sign-out finishes and runs one sign-out for repeated requests', async () => {
    useDatabase(`signout-busy-${Date.now()}`)
    const assign = vi.spyOn(location, 'assign').mockImplementation(() => {})
    let again: () => Promise<void> = async () => undefined
    const { unmount } = await render(<Harness onSecond={(f) => { again = f }} />)
    const dialog = document.querySelector('[data-testid="confirm-dialog"]')!
    const confirm = [...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Sign out')!

    await click(confirm)
    await waitFor(() => api.logout.mock.calls.length === 1, 'the sign-out request')
    // While the server answers, the button shows it is working and ignores another tap.
    expect(confirm.getAttribute('aria-busy')).toBe('true')
    await click(confirm)
    // A sign-out started elsewhere on the page (another button) joins the running one.
    const joined = again()
    await flush()
    expect(api.logout).toHaveBeenCalledTimes(1)

    gate.release()
    await joined
    // The provider sign-out still happens, once.
    expect(assign).toHaveBeenCalledTimes(1)
    expect(assign).toHaveBeenCalledWith('https://idp.example/end-session')
    assign.mockRestore()
    await unmount()
  })
})
