// @vitest-environment happy-dom
// routine-webhook-trigger: the trigger "When an app calls its address" and the
// address in the When card's details (D6), and the run's source in the history.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import { publishEncryption } from '../../lib/e2ee'
import { resetCatalogueCache } from '../../lib/rules/catalogue'
import { createRule } from '../../lib/rules/store'
import { triggerText } from '../../lib/rules/summary'
import { triggerOutput } from '../../lib/rules/steps'
import type { RoutineStep } from '../../lib/types'
import { click, mockFetch, render, waitFor } from '../../ui/test-utils'
import { RoutineEditor } from './RoutineEditor'
import { sourceText } from './RunHistory'

let n = 0
const LOG: RoutineStep[] = [{ id: 'a', kind: 'log_habit', in: { habit: { literal: { task: 'walk' } }, state: { literal: 'done' } } }]
let requests: { method: string; path: string }[] = []
let hook: { created_at: number; last_used_at: number | null } | null = null

beforeEach(() => {
  useDatabase(`routine-address-${Date.now()}-${n++}`)
  resetDeviceId()
  requests = []
  hook = null
  localStorage.clear()
  resetCatalogueCache()
  publishEncryption({ enabled: false })
  mockFetch((method, path) => {
    requests.push({ method, path })
    if (path === '/api/v1/me/rules') return { enabled: true, paused: false, rules: {} }
    if (path === '/api/v1/me/rules/catalogue') return { steps: [] }
    if (path === '/api/v1/me/rules/runs') return { runs: [] }
    if (path === '/api/v1/rules/test') return { run: { outcome: 'applied', failed_step: -1 }, steps: [], writes: 1, test: true }
    if (path === '/api/v1/webhooks') return { webhooks: [], events: [] }
    if (path === '/api/v1/me') return { user: { id: 'u1' }, mfa: {} }
    if (/\/api\/v1\/rules\/[^/]+\/hook$/.test(path)) {
      if (method === 'POST') {
        hook = { created_at: Date.now(), last_used_at: null }
        return { hook, url: 'https://todo.example.com/api/v1/hooks/oth_secret' }
      }
      if (method === 'DELETE') {
        hook = null
        return {}
      }
      return { hook }
    }
    return {}
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const details = () => document.querySelector<HTMLElement>('[data-trigger-details]')
const openDetails = async () => {
  await click(document.querySelector<HTMLButtonElement>('[data-when-card] [data-word="When"]')!)
  await waitFor(() => !!document.querySelector('[data-word-choices] [role="option"]'), 'the list')
  await click([...document.querySelectorAll('[data-word-choices] [role="option"]')].find((o) => o.textContent?.startsWith('When an app calls its address'))!)
  await waitFor(() => !!details(), 'the details')
}

describe('Routine address', () => {
  it('a webhook trigger outputs the day, takes no condition and reads as words', () => {
    expect(triggerOutput({ kind: 'webhook' }, true)).toBe('date')
    expect(triggerText({ kind: 'webhook' }, { labels: [], projects: [], sections: [] })).toBe('when an app calls its address')
    expect(sourceText({ source: 'webhook', run_as: 'u1', test: false }, undefined, 'u1', { labels: [], projects: [], sections: [] })).toBe('Called from its address')
  })

  it('"Create and copy": made once with the secret shown, then replaced and removed, each confirmed in the card', async () => {
    const id = await createRule({ name: 'Steps done', trigger: { kind: 'webhook' }, actions: null, steps: LOG })
    const r = await render(<RoutineEditor rule={(await db.rules.get(id))!} onBack={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-when-card]'), 'the card')
    expect(document.querySelector('[data-when-card] [data-word="Condition"]')).toBeNull()
    await openDetails()
    await waitFor(() => !!details()!.querySelector('[data-routine-address-make]'), 'Create address')
    expect(document.querySelector('[data-overlay="dialog"]')).toBeNull()
    await click(details()!.querySelector('[data-routine-address-make]')!)
    await waitFor(() => details()!.querySelector('[data-testid="routine-address-url"]')?.textContent === 'https://todo.example.com/api/v1/hooks/oth_secret', 'the URL shown once')
    expect(details()!.querySelector('[data-routine-address-status]')!.textContent).toMatch(/never called/)

    await click(details()!.querySelector('[data-routine-address-rotate]')!)
    await waitFor(() => !!details()!.querySelector('[data-routine-address-confirm="rotate"]'), 'the confirmation')
    await click(details()!.querySelector('[data-routine-address-confirm-button]')!)
    await waitFor(() => requests.filter((q) => q.method === 'POST' && q.path.endsWith('/hook')).length === 2, 'replaced')

    await click(details()!.querySelector('[data-routine-address-remove]')!)
    await click(details()!.querySelector('[data-routine-address-confirm-button]')!)
    await waitFor(() => !!details()!.querySelector('[data-routine-address-make]'), 'removed')
    expect(details()!.querySelector('[data-testid="routine-address-url"]')).toBeNull()
    await r.unmount()
  })

  it('a routine saved with another trigger says to save first, and asks the server nothing', async () => {
    const id = await createRule({ name: 'By hand', trigger: { kind: 'manual' }, actions: null, steps: LOG })
    const r = await render(<RoutineEditor rule={(await db.rules.get(id))!} onBack={() => {}} />)
    await waitFor(() => !!document.querySelector('[data-when-card]'), 'the card')
    await openDetails()
    expect(details()!.querySelector('[data-routine-address="unsaved"]')!.textContent).toBe('Save the routine to get its address.')
    expect(requests.some((q) => q.path.endsWith('/hook'))).toBe(false)
    await r.unmount()
  })
})
