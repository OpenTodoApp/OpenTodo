// @vitest-environment happy-dom
// The titles switch an account has in the apps (OpenSpec change encrypted-reminder-titles
// D1, D3; native-shells "Task titles in notifications on an encrypted account").
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { clearLocalData, db, setMeta } from './db'
import { includeTitles, setShellTitles, shellTitles, shellTitlesEnabled } from './shellTitles'

const encrypt = (on: boolean) => setMeta('e2ee.enabled', on)

beforeEach(async () => {
  await db.delete()
  await db.open()
})

describe('the titles switch of the account', () => {
  it('without encryption is "Include task titles", on until turned off', async () => {
    expect(await shellTitles()).toEqual({ encrypted: false, on: true })
    await setShellTitles({ encrypted: false, on: false })
    expect(await shellTitles()).toEqual({ encrypted: false, on: false })
    expect(await includeTitles()).toBe(false)
  })

  it('on an encrypted account is its own, off until turned on', async () => {
    await encrypt(true)
    expect(await shellTitles()).toEqual({ encrypted: true, on: false })
    await setShellTitles({ encrypted: true, on: true })
    expect(await shellTitles()).toEqual({ encrypted: true, on: true })
    expect(await shellTitlesEnabled()).toBe(true)
    await setShellTitles({ encrypted: true, on: false })
    expect(await shellTitlesEnabled()).toBe(false)
  })

  it('a choice made before the account was encrypted does not count', async () => {
    await setShellTitles({ encrypted: false, on: true })
    await encrypt(true)
    expect(await shellTitlesEnabled()).toBe(false)
  })

  it('neither switch changes the other', async () => {
    await setShellTitles({ encrypted: false, on: false })
    await encrypt(true)
    await setShellTitles({ encrypted: true, on: true })
    // What the server is told with a push subscription stays "Include task titles".
    expect(await includeTitles()).toBe(false)
    await encrypt(false)
    expect(await shellTitles()).toEqual({ encrypted: false, on: false })
    await setShellTitles({ encrypted: false, on: true })
    await encrypt(true)
    await setShellTitles({ encrypted: true, on: false })
    expect(await includeTitles()).toBe(true)
  })

  it('sign-out forgets both', async () => {
    await setShellTitles({ encrypted: false, on: false })
    await setShellTitles({ encrypted: true, on: true })
    await clearLocalData()
    expect(await shellTitles()).toEqual({ encrypted: false, on: true })
    await encrypt(true)
    expect(await shellTitles()).toEqual({ encrypted: true, on: false })
  })
})
