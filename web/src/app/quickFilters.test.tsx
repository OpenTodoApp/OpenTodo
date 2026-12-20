// @vitest-environment happy-dom
// Quick filters (OpenSpec change quick-filters; GitHub issue 2399): the list's Filter
// menu is one compact panel with the quick filters on one line each, Custom… (the
// view's query filter in place, also in the Inbox and Today) and Edit quick filters…,
// whose order and choice are one synced preference.
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, getMeta } from '../lib/db'
import { createLabel } from '../lib/labels'
import { createTask, mutate, resetDeviceId } from '../lib/ops'
import { quickQueries } from '../lib/quickFilters'
import { click, key, mockFetch, noPublicLinks, render, waitFor } from '../ui/test-utils'
import { TaskListView } from './TaskListView'

beforeEach(async () => {
  mockFetch(noPublicLinks)
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
})
afterEach(() => { vi.unstubAllGlobals() })

const trigger = (root: ParentNode) => root.querySelector<HTMLButtonElement>('[data-page-header] [data-duration-filter] [data-filter-menu]')!
const items = () => [...document.querySelectorAll<HTMLElement>('[data-overlay] [role^="menuitem"]')].map((el) => el.dataset.menuLabel)
const titles = (root: ParentNode) => [...root.querySelectorAll('[data-task-id] [data-row-title]')].map((el) => el.textContent)

async function typeInto(input: HTMLInputElement, value: string) {
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
}

describe('the Filter menu', () => {
  it('lists the quick filters on one line each, then Custom… and Edit quick filters…', async () => {
    await createTask({ title: 'Quick one', estimate_minutes: 10 })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => titles(r.container).includes('Quick one'), 'the Inbox')
    await click(trigger(r.container))
    await waitFor(() => items().length > 0, 'the menu')
    expect(items()).toEqual(['Quick wins', 'Under 30 min', 'Over 1 h', 'Unestimated', 'Custom…', 'Add filter…', 'Edit quick filters…'])
    // One line: no description under a quick filter.
    expect(document.querySelector('[data-action="duration-quick"] [id$="-d"]')).toBeNull()
    await click(document.querySelector('[data-action="duration-quick"]')!)
    await waitFor(() => !!r.container.querySelector('[data-duration-active]'), 'the chip')
    expect(document.activeElement).toBe(trigger(r.container))
    await click(trigger(r.container))
    await waitFor(() => items().includes('Clear filter'), 'Clear filter while one is on')
    await r.unmount()
  })

  it('Custom… filters Today by a query in place, Escape goes back, and the chip opens it again', async () => {
    const errand = await createLabel({ name: 'errand' })
    const today = new Date()
    const date = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
    await createTask({ title: 'Post the parcel', due: { date }, labels: [errand] })
    await createTask({ title: 'Write the report', due: { date } })
    const r = await render(<TaskListView route={{ view: 'today' }} />)
    await waitFor(() => titles(r.container).includes('Write the report'), 'Today')
    await click(trigger(r.container))
    await waitFor(() => !!document.querySelector('[data-action="custom"]'), 'Custom…')
    await click(document.querySelector('[data-action="custom"]')!)
    await waitFor(() => !!document.querySelector('[data-query-filter-label="errand"]'), 'the query step')
    expect(document.activeElement).toBe(document.querySelector('[data-query-filter-input]'))
    await click(document.querySelector('[data-query-filter-label="errand"]')!)
    await waitFor(async () => (await getMeta('today.filter', '')) === '@errand', 'the stored query')
    await waitFor(() => !titles(r.container).includes('Write the report'), 'Today narrowed')
    expect(titles(r.container)).toContain('Post the parcel')
    // Escape goes back to the items, a second one closes the menu.
    await key(document.querySelector('[data-query-filter-input]')!, 'Escape')
    await waitFor(() => !document.querySelector('[data-query-filter-form]') && items().includes('Quick wins'), 'back to the items')
    await key(document.activeElement ?? document.body, 'Escape')
    await waitFor(() => items().length === 0, 'closed')
    // The chip opens the menu at the query step.
    await click(r.container.querySelector('[data-query-filter-chip] button')!)
    await waitFor(() => document.querySelector<HTMLInputElement>('[data-query-filter-input]')?.value === '@errand', 'the query step again')
    await r.unmount()
  })

  it('Edit quick filters… hides one and moves another with Alt+Up, saved as one synced preference', async () => {
    await createTask({ title: 'Quick one', estimate_minutes: 10 })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => titles(r.container).includes('Quick one'), 'the Inbox')
    await click(trigger(r.container))
    await waitFor(() => !!document.querySelector('[data-action="edit"]'), 'Edit quick filters…')
    await click(document.querySelector('[data-action="edit"]')!)
    await waitFor(() => !!document.querySelector('[data-quick-filters-edit]'), 'the edit step')
    await click(document.querySelector('[data-quick-filter-shown="unestimated"]')!)
    await waitFor(async () => (await db.userPrefs.get('me'))?.quick_filters === 'quick,under30,over60,-unestimated', 'hidden')
    await key(document.querySelector('[data-quick-filter-shown="under30"]')!, 'ArrowUp', { altKey: true })
    await waitFor(async () => (await db.userPrefs.get('me'))?.quick_filters === 'under30,quick,over60,-unestimated', 'moved')
    // Through the op log, so it syncs.
    expect((await db.outbox.toArray()).some((o) => o.entity === 'user_prefs' && o.field === 'quick_filters')).toBe(true)
    await key(document.querySelector('[data-quick-filters-edit]')!, 'Escape')
    await waitFor(() => items().includes('Quick wins'), 'the items')
    expect(items().slice(0, 3)).toEqual(['Under 30 min', 'Quick wins', 'Over 1 h'])
    expect(items()).not.toContain('Unestimated')
    await r.unmount()
  })

  it('an invalid query keeps the last valid one and shows the error in the panel', async () => {
    await createTask({ title: 'Renew passport', priority: 1 })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => titles(r.container).includes('Renew passport'), 'the Inbox')
    await click(trigger(r.container))
    await waitFor(() => !!document.querySelector('[data-action="custom"]'), 'Custom…')
    await click(document.querySelector('[data-action="custom"]')!)
    await waitFor(() => !!document.querySelector('[data-query-filter-input]'), 'the query step')
    await typeInto(document.querySelector<HTMLInputElement>('[data-query-filter-input]')!, 'p1')
    await waitFor(async () => (await getMeta('inbox.filter', '')) === 'p1', 'p1')
    await typeInto(document.querySelector<HTMLInputElement>('[data-query-filter-input]')!, 'p1 &')
    await waitFor(() => !!document.querySelector('[data-query-filter-error]')?.textContent, 'the error')
    expect(await getMeta('inbox.filter', '')).toBe('p1')
    await r.unmount()
  })

  it('applies a typed query after a pause, and shows an error only once typing stops', async () => {
    await createTask({ title: 'Renew passport', priority: 1 })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => titles(r.container).includes('Renew passport'), 'the Inbox')
    await click(trigger(r.container))
    await waitFor(() => !!document.querySelector('[data-action="custom"]'), 'Custom…')
    await click(document.querySelector('[data-action="custom"]')!)
    await waitFor(() => !!document.querySelector('[data-query-filter-input]'), 'the query step')
    const input = () => document.querySelector<HTMLInputElement>('[data-query-filter-input]')!
    await typeInto(input(), 'p')
    await typeInto(input(), 'p1')
    // The field follows each key; the list and the stored query wait for the pause.
    expect(input().value).toBe('p1')
    expect(await getMeta('inbox.filter', '')).toBe('')
    await waitFor(async () => (await getMeta('inbox.filter', '')) === 'p1', 'applied after the pause')
    // Half-typed, no red: the error line keeps its place, empty, until typing stops.
    await typeInto(input(), 'p1 &')
    expect(document.querySelector('[data-query-filter-error]')?.textContent ?? '').toBe('')
    await waitFor(() => !!document.querySelector('[data-query-filter-error]')?.textContent, 'the error after the pause')
    expect(await getMeta('inbox.filter', '')).toBe('p1')
    await r.unmount()
  })

  it('Custom… is checked while a query is on', async () => {
    await createTask({ title: 'Renew passport', priority: 1 })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => titles(r.container).includes('Renew passport'), 'the Inbox')
    await click(trigger(r.container))
    await waitFor(() => !!document.querySelector('[data-action="custom"]'), 'Custom…')
    expect(document.querySelector('[data-action="custom"]')!.getAttribute('aria-checked')).toBe('false')
    await click(document.querySelector('[data-action="custom"]')!)
    await waitFor(() => !!document.querySelector('[data-query-filter-input]'), 'the query step')
    await typeInto(document.querySelector<HTMLInputElement>('[data-query-filter-input]')!, 'p1')
    await key(document.querySelector('[data-query-filter-input]')!, 'Enter')
    await waitFor(() => !!r.container.querySelector('[data-query-filter-chip]'), 'the chip')
    await click(trigger(r.container))
    await waitFor(() => document.querySelector('[data-action="custom"]')?.getAttribute('aria-checked') === 'true', 'Custom… checked')
    await r.unmount()
  })

  it('three quick moves all land: the editor does not take back its own earlier writes', async () => {
    await createTask({ title: 'Quick one', estimate_minutes: 10 })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => titles(r.container).includes('Quick one'), 'the Inbox')
    await click(trigger(r.container))
    await waitFor(() => !!document.querySelector('[data-action="edit"]'), 'Edit quick filters…')
    await click(document.querySelector('[data-action="edit"]')!)
    await waitFor(() => !!document.querySelector('[data-quick-filters-edit]'), 'the edit step')
    const row = () => document.querySelector('[data-quick-filter-shown="unestimated"]')!
    for (let i = 0; i < 3; i++) await key(row(), 'ArrowUp', { altKey: true })
    await waitFor(async () => (await db.userPrefs.get('me'))?.quick_filters === 'unestimated,quick,under30,over60', 'every move stored')
    // Once the writes have read back, the rows show the last order.
    const order = () => [...document.querySelectorAll('[data-quick-filter-shown]')].map((el) => el.getAttribute('data-quick-filter-shown')).join(',')
    await waitFor(() => order() === 'unestimated,quick,under30,over60', 'the rows in the last order')
    await r.unmount()
  })
})

// quick-filter-queries (GitHub issue 3115): named queries saved in the Filter menu.
describe('named queries', () => {
  const stored = async () => quickQueries((await db.userPrefs.get('me'))?.quick_queries)

  it('reads a malformed value as none, leaves out entries without a name or query, and keeps unknown keys', () => {
    expect(quickQueries('')).toEqual([])
    expect(quickQueries('{oops')).toEqual([])
    expect(quickQueries('{"name":"x"}')).toEqual([])
    expect(quickQueries('[{"name":"Actionable","query":"no date","pin":1},{"name":"","query":"p1"},{"query":"p2"},7]'))
      .toEqual([{ name: 'Actionable', query: 'no date', pin: 1 }])
  })

  it('Add filter… checks the query, saves it as a synced and encrypted preference, applies it, and lists it in the menu', async () => {
    await createTask({ title: 'Renew passport', priority: 1 })
    await createTask({ title: 'Water plants' })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => titles(r.container).includes('Water plants'), 'the Inbox')
    await click(trigger(r.container))
    await waitFor(() => !!document.querySelector('[data-action="add-query"]'), 'Add filter…')
    await click(document.querySelector('[data-action="add-query"]')!)
    await waitFor(() => !!document.querySelector('[data-quick-query-form]'), 'the form')
    await typeInto(document.querySelector<HTMLInputElement>('[data-quick-query-name]')!, 'Urgent')
    await typeInto(document.querySelector<HTMLInputElement>('[data-quick-query-query]')!, 'p1 &')
    await click(document.querySelector('[data-quick-query-save]')!)
    await waitFor(() => document.querySelector('[data-quick-query-query]')?.getAttribute('aria-invalid') === 'true', 'the parser error')
    expect(await stored()).toEqual([])
    await typeInto(document.querySelector<HTMLInputElement>('[data-quick-query-query]')!, 'p1')
    await click(document.querySelector('[data-quick-query-save]')!)
    await waitFor(async () => (await stored()).length === 1, 'saved')
    expect(await stored()).toEqual([{ name: 'Urgent', query: 'p1' }])
    expect((await db.outbox.toArray()).some((o) => o.entity === 'user_prefs' && o.field === 'quick_queries')).toBe(true)
    await waitFor(() => !titles(r.container).includes('Water plants'), 'applied')
    expect(await getMeta('inbox.filter', '')).toBe('p1')
    await click(trigger(r.container))
    await waitFor(() => items().includes('Urgent'), 'in the menu')
    expect(items().indexOf('Urgent')).toBe(items().indexOf('Unestimated') + 1)
    expect(document.querySelector('[data-action="query-0"]')!.getAttribute('aria-checked')).toBe('true')
    expect(document.querySelector('[data-action="custom"]')!.getAttribute('aria-checked')).toBe('false')
    // Choosing it again turns it off.
    await click(document.querySelector('[data-action="query-0"]')!)
    await waitFor(async () => (await getMeta('inbox.filter', '')) === '', 'cleared')
    await r.unmount()
  })

  it('Edit quick filters… edits and removes a named query', async () => {
    await createTask({ title: 'Water plants' })
    await mutate('user_prefs', 'me', { quick_queries: JSON.stringify([{ name: 'Urgent', query: 'p1' }, { name: 'Unplanned', query: 'no date' }]) })
    const r = await render(<TaskListView route={{ view: 'inbox' }} />)
    await waitFor(() => titles(r.container).includes('Water plants'), 'the Inbox')
    await click(trigger(r.container))
    await waitFor(() => !!document.querySelector('[data-action="edit"]'), 'Edit quick filters…')
    await click(document.querySelector('[data-action="edit"]')!)
    await waitFor(() => !!document.querySelector('[data-quick-query-edit="0"]'), 'the named queries')
    await click(document.querySelector('[data-quick-query-edit="0"]')!)
    await waitFor(() => !!document.querySelector('[data-quick-query-form]'), 'the form in place')
    expect(document.querySelector<HTMLInputElement>('[data-quick-query-query]')!.value).toBe('p1')
    await typeInto(document.querySelector<HTMLInputElement>('[data-quick-query-name]')!, 'Very urgent')
    await click(document.querySelector('[data-quick-query-save]')!)
    await waitFor(async () => (await stored())[0]?.name === 'Very urgent', 'renamed')
    await waitFor(() => !!document.querySelector('[data-quick-query-remove="1"]'), 'the rows again')
    await click(document.querySelector('[data-quick-query-remove="1"]')!)
    await waitFor(async () => (await stored()).length === 1, 'removed')
    expect(await stored()).toEqual([{ name: 'Very urgent', query: 'p1' }])
    await r.unmount()
  })
})
