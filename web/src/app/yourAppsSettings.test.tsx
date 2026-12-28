// @vitest-environment happy-dom
// Settings → Integrations → Your apps (OpenSpec change your-apps).
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { appsValue } from '../lib/apps'
import { db } from '../lib/db'
import { mutate, resetDeviceId } from '../lib/ops'
import { undoBatch } from '../lib/undo'
import { USER_PREFS_ID } from '../lib/userPrefs'
import { click, render, type, waitFor } from '../ui/test-utils'
import { bulkToast, hideBulkToast } from './bulk/toastStore'
import { YourAppsSection } from './YourAppsSettings'

const stored = async () => (await db.userPrefs.get(USER_PREFS_ID))?.apps
const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)

beforeEach(async () => { await db.delete(); await db.open(); resetDeviceId(); hideBulkToast() })

describe('Your apps settings', () => {
  it('adds an address, refuses one that is not, and removes an app that added itself for good', async () => {
    await mutate('user_prefs', USER_PREFS_ID, { apps: appsValue([{ app: 'read', url: 'https://read.example.com', by: 't1' }]) })
    await render(<YourAppsSection />)
    await waitFor(() => !!$('[data-your-app-remove="read"]'), 'Read')
    await type($<HTMLInputElement>('[data-your-app-input]')!, 'javascript:alert(1)')
    await click($('[data-your-app-add]')!)
    expect($('[data-your-app-problem]')?.textContent).toMatch(/web address/)
    await type($<HTMLInputElement>('[data-your-app-input]')!, 'https://family.example.com/')
    await click($('[data-your-app-add]')!)
    await waitFor(() => !!$('[data-your-app-remove="family"]'), 'Family')
    await click($('[data-your-app-remove="read"]')!)
    await waitFor(() => !$('[data-your-app-remove="read"]'), 'Read gone')
    expect(JSON.parse((await stored())!)).toEqual([
      { app: 'read', url: 'https://read.example.com', by: 't1', off: true },
      { app: 'family', url: 'https://family.example.com', by: '' },
    ])
    // Remove has Undo (spec your-apps): the same entry is back, with the token that added it.
    await waitFor(() => !!bulkToast(), 'the undo offer')
    expect(bulkToast()).toMatchObject({ label: 'Removed “OpenTodo Read”' })
    await undoBatch(bulkToast()!.undoId!)
    await waitFor(() => !!$('[data-your-app-remove="read"]'), 'Read is back')
    expect(JSON.parse((await stored())!)[0]).toEqual({ app: 'read', url: 'https://read.example.com', by: 't1' })
  })
})
