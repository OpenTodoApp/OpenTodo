// @vitest-environment happy-dom
// Habit partners in the app (OpenSpec change habit-partners).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db, setMeta, useDatabase } from '../../../lib/db'
import type { HabitPartner } from '../../../lib/habitPartners'
import { createTask, resetDeviceId, updateTask } from '../../../lib/ops'
import { click, mockFetch, render, type, waitFor } from '../../../ui/test-utils'
import { NotificationBell } from '../../NotificationBell'
import { parseRoute, routePath } from '../../router'
import HabitsScreen from '../HabitsScreen'
import { HabitPage } from '../HabitPage'
import { cheer, partner, sharedHabit } from '../../stories/habitPartners'
import { PartnerPage } from './PartnerPage'

const TODAY = '2026-11-11'
let n = 0
let server: HabitPartner[] = []
let sent: { method: string; path: string; body: unknown }[] = []
beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 10, 11, 12, 0))
  useDatabase(`partners-${Date.now()}-${n++}`)
  await db.meta.put({ key: 'userId', value: 'u1' })
  resetDeviceId()
  server = []
  sent = []
  mockFetch((method, path, init) => {
    if (!path.includes('habit')) return {}
    if (method !== 'GET') sent.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined })
    return { partners: server }
  })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

async function habit(title: string, extra: Record<string, unknown> = {}): Promise<string> {
  const id = await createTask({ title, due: { date: TODAY }, recurrence: 'every day' })
  await updateTask(id, { habit: true, ...extra })
  return id
}
const put = async (list: HabitPartner[]) => { server = list; await setMeta('habitPartners', list) }
const $ = <E extends HTMLElement>(s: string) => document.querySelector<E>(s)
const run = (id: string, marks = '-xx.xxx') => partner({ id: 'p1', habit_id: id, habit: sharedHabit('Run', '#3b82f6', TODAY, marks), days_together: 4 })

describe('the Habits screen', () => {
  it('shows a habit done together once, as two rings that join when both are done', async () => {
    const id = await habit('Run')
    await habit('Read')
    await put([run(id)])
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!$(`[data-together="${id}"]`), 'the card')
    expect(document.querySelectorAll(`[data-habit-row="${id}"]`)).toHaveLength(1)
    expect($('[data-two-rings]')!.dataset.twoRings).toBe('apart')
    expect($('[data-days-together]')!.textContent).toBe('4 days together')
    expect(document.body.textContent).toContain('Marta is done')
    await click($(`[data-together="${id}"] [data-check-in]`)!)
    await waitFor(() => $('[data-two-rings]')!.dataset.twoRings === 'joined', 'the rings join')
    expect(document.querySelectorAll('[data-pair-week] [data-both]')).toHaveLength(1)
    await r.unmount()
  })

  it('keeps a habit as an ordinary row while the partner’s cannot be shown', async () => {
    const id = await habit('Run')
    await put([{ ...run(id), habit: null }])
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!$(`[data-habit-row="${id}"]`), 'the row')
    expect($('[data-together]')).toBeNull()
    await r.unmount()
  })

  it('waves once while the day is still to do, and not once it is done', async () => {
    const guitar = partner({ id: 'g', mode: 'watch', habit: sharedHabit('Guitar', '', TODAY, '.xx.xxo') })
    await habit('Read')
    await put([guitar])
    const r = await render(<HabitsScreen />)
    await waitFor(() => !!$('[data-wave]'), 'Wave')
    server = [{ ...guitar, waved_today: true }]
    await click($('[data-wave]')!)
    await waitFor(() => $('[data-wave]')!.textContent === 'Waved', 'waved')
    expect(sent).toEqual([{ method: 'POST', path: '/api/v1/habit-partners/g/cheers', body: { kind: 'wave' } }])
    expect($<HTMLButtonElement>('[data-wave]')!.disabled).toBe(true)
    await put([{ ...guitar, habit: sharedHabit('Guitar', '', TODAY, '.xx.xxx') }])
    await waitFor(() => !$('[data-wave]'), 'no wave for a kept day')
    await r.unmount()
  })
})

describe('answering an invitation', () => {
  const invitation = partner({ id: 'i', status: 'received', invited: { title: 'Run', rule: 'every day', target: 3, period: 'week', color: '' } })

  it('can take a habit I already have, and turns Habits on', async () => {
    const mine = await habit('Jog')
    await put([invitation])
    const r = await render(<PartnerPage id="i" />)
    await waitFor(() => !!$('[data-partner-use-mine]'), 'the choice')
    await click($('[data-partner-use-mine]')!)
    expect(document.body.textContent).toContain('Marta invites you to do Run together')
    expect(document.body.textContent).toContain('3 times a week')
    const select = $<HTMLSelectElement>('[data-partner-habit]')!
    select.value = mine
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await click($('[data-partner-accept]')!)
    await waitFor(() => sent.length > 0, 'sent')
    expect(sent[0]).toEqual({ method: 'POST', path: '/api/v1/habit-partners/i/accept', body: { habit_id: mine } })
    await waitFor(async () => (await db.userPrefs.toArray())[0]?.habits === 'on', 'Habits on')
    await r.unmount()
  })

  it('is refused offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    await put([invitation])
    const r = await render(<PartnerPage id="i" />)
    await waitFor(() => !!$('[data-partner-accept]'), 'Accept')
    expect($<HTMLButtonElement>('[data-partner-accept]')!.disabled).toBe(true)
    await r.unmount()
  })
})

describe('a partner’s page', () => {
  it('sends my words, thanks for theirs and never shows a closed note’s text', async () => {
    const id = await habit('Run')
    const p = { ...run(id), cheers: [cheer({ id: 's', kind: 'sealed', open: false, opens_in: 2 }), cheer({ id: 'c', text: '<b>Hero</b>' })] }
    await put([p])
    const r = await render(<PartnerPage id="p1" />)
    await waitFor(() => !!$('[data-cheer-bar]'), 'the page')
    expect($('[data-sealed]')!.textContent).toBe('A note from MartaOpens after 2 more days')
    // Their words are text, never markup.
    expect($('[data-cheer="c"]')!.textContent).toContain('<b>Hero</b>')
    await type($<HTMLInputElement>('[data-cheer-text]')!, 'Go!')
    await click($('[data-cheer-send]')!)
    await waitFor(() => sent.length === 1 && $<HTMLInputElement>('[data-cheer-text]')!.value === '', 'sent and cleared')
    await click($('[data-thank]')!)
    await waitFor(() => sent.length === 2, 'thanked')
    expect(sent.map((x) => [x.path, x.body])).toEqual([
      ['/api/v1/habit-partners/p1/cheers', { kind: 'cheer', text: 'Go!' }], ['/api/v1/habit-partners/p1/cheers/c/thanks', undefined]])
    await r.unmount()
  })

  it('has nothing to send where only I do the habit, and says when it is over', async () => {
    const id = await habit('Run')
    await put([partner({ id: 'w', mode: 'watch', habit_id: id })])
    const r = await render(<PartnerPage id="w" />)
    await waitFor(() => document.body.textContent!.includes('Marta cheers for you'), 'the page')
    expect($('[data-cheer-bar]')).toBeNull()
    await put([])
    await waitFor(() => !!$('[data-partner-missing]'), 'over')
    await r.unmount()
  })
})

describe('inviting from a habit’s page', () => {
  it('sends the address and who does it', async () => {
    const id = await habit('Run')
    const r = await render(<HabitPage id={id} />)
    await waitFor(() => !!$('[data-invite-partner]'), 'Invite a partner')
    await click($('[data-invite-partner]')!)
    await type($<HTMLInputElement>('[data-partner-email]')!, 'ben@example.com')
    await click($('[data-partner-mode="watch"]')!)
    await click($('[data-partner-invite]')!)
    await waitFor(() => sent.length === 1, 'sent')
    expect(sent[0]).toEqual({ method: 'POST', path: `/api/v1/habits/${id}/partners`, body: { email: 'ben@example.com', mode: 'watch' } })
    await r.unmount()
  })
})

it('has an address that opens the partner’s page, and the bell leads there', async () => {
  expect(parseRoute('/habits/with/p1')).toEqual({ view: 'habits', partner: 'p1' })
  expect(routePath({ view: 'habits', partner: 'p1' })).toBe('/habits/with/p1')
  await db.notifications.put({ id: 'n', kind: 'habit_cheer', createdAt: 1, readAt: null, payload: { partnershipId: 'p1', actorId: 'u-marta', actorName: 'Marta', habitTitle: 'Run', cheer: 'cheer', text: 'Go!', at: 1 } })
  const r = await render(<NotificationBell />)
  await waitFor(() => !!$('[data-notifications]'), 'the bell')
  await click($('[data-notifications]')!)
  await waitFor(() => !!$('[data-kind="habit_cheer"]'), 'the cheer')
  expect($('[data-kind="habit_cheer"]')!.textContent).toBe('Marta cheered for Run“Go!”')
  await click($('[data-kind="habit_cheer"]')!)
  await waitFor(() => location.pathname === '/habits/with/p1', 'the page')
  await r.unmount()
})
