// @vitest-environment happy-dom
// How you work (OpenSpec change open-loops-method, tasks 6.1 and 6.4).
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db, useDatabase } from '../../lib/db'
import { closeHelp, useHelpRequest } from '../../lib/helpRequest'
import { createLabel } from '../../lib/labels'
import { readMethodMode, setMethodMode } from '../../lib/method/mode'
import { createProject, createTask, resetDeviceId } from '../../lib/ops'
import { getStartView } from '../../lib/views'
import { click, flush, render, type, waitFor } from '../../ui/test-utils'
import { act } from 'react'
import { FeaturesSettings } from '../FeaturesSettings'
import { HowYouWorkSection } from './HowYouWorkSection'
import { FirstRunGuide } from '../FirstRun'
import { closeStartGuide } from '../../lib/startGuide'

let n = 0
beforeEach(() => {
  useDatabase(`how-you-work-${Date.now()}-${n++}`)
  resetDeviceId()
})
afterEach(() => { closeHelp(); closeStartGuide() })

let opened: string | null = null
function Spy() { opened = useHelpRequest()?.screen ?? null; return null }
const radio = (mode: string) => document.querySelector<HTMLButtonElement>(`[data-method-mode="${mode}"]`)!
const button = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === label)!

describe('Choosing how you work', () => {
  it('Pick Open Loops first: the mode is written and no start view is offered (fewer-destinations D4)', async () => {
    const r = await render(<HowYouWorkSection />)
    await waitFor(() => radio('lists')?.getAttribute('aria-checked') === 'true')
    await click(radio('first'))
    await waitFor(() => radio('first').getAttribute('aria-checked') === 'true')
    expect(readMethodMode(await db.userPrefs.get('me'))).toBe('first')
    expect(document.querySelector('[data-offer="start"]')).toBeNull()
    expect(await getStartView()).toBe('inbox')
    await r.unmount()
  })

  it('Learn before choosing opens the method overview in Help and changes nothing', async () => {
    const r = await render(<><HowYouWorkSection /><Spy /></>)
    await waitFor(() => !!document.querySelector('[data-learn-method]'))
    await click(document.querySelector('[data-learn-method]')!)
    expect(opened).toBe('method/overview')
    expect(await db.userPrefs.get('me')).toBeUndefined()
    await r.unmount()
  })

  it('Accept the starter labels: four contexts, skipping none when "home" has no @', async () => {
    await createLabel({ name: 'home' })
    const r = await render(<HowYouWorkSection />)
    await waitFor(() => !!radio('companion'))
    await click(radio('companion'))
    await waitFor(() => !!document.querySelector('[data-offer="contexts"]'))
    expect(document.querySelector('[data-offer="start"]')).toBeNull()
    await click(button('Create them'))
    await waitFor(() => !document.querySelector('[data-offer="contexts"]'))
    const names = (await db.labels.toArray()).map((l) => l.name).sort()
    expect(names).toEqual(['@calls', '@computer', '@errands', '@home', 'home'])
    expect((await db.outbox.toArray()).filter((o) => o.entity === 'label' && o.field === 'name')).toHaveLength(5)
    await r.unmount()
  })

  it('Contexts already exist: no starter offer', async () => {
    await createLabel({ name: '@office' })
    const r = await render(<HowYouWorkSection />)
    await waitFor(() => !!radio('first'))
    // eslint-disable-next-line test-hygiene/no-fixed-wait -- the label read has no visible sign before the choice
    await flush(50)
    await click(radio('first'))
    await waitFor(() => radio('first').getAttribute('aria-checked') === 'true')
    expect(document.querySelector('[data-offer="contexts"]')).toBeNull()
    await r.unmount()
  })
})

describe('The mode is presentation only (open-loops "How you work preference")', () => {
  it('Switching back loses nothing: each switch writes one user_prefs op and nothing else', async () => {
    const project = await createProject({ name: 'Garage' })
    await createTask({ title: 'Measure wall', project_id: project })
    await db.outbox.clear()
    for (const mode of ['companion', 'first', 'lists'] as const) await setMethodMode(mode)
    const ops = (await db.outbox.toArray()).map((o) => [o.entity, o.field, o.value])
    expect(ops).toEqual([['user_prefs', 'method_mode', 'companion'], ['user_prefs', 'method_mode', 'first'], ['user_prefs', 'method_mode', 'lists']])
    expect((await db.tasks.toArray()).map((x) => x.title)).toEqual(['Measure wall'])
  })

  it('Setup again: it opens on Welcome over the current screen, and leaving it writes nothing (full-page-setup D6)', async () => {
    await setMethodMode('companion')
    const r = await render(<><HowYouWorkSection /><FirstRunGuide /></>)
    await waitFor(() => radio('companion')?.getAttribute('aria-checked') === 'true')
    const before = await db.outbox.count()
    expect(document.querySelector('[data-setup]')).toBeNull()
    await click(document.querySelector('[data-start-guide-again]')!)
    await waitFor(() => document.querySelector('[data-setup]')?.getAttribute('data-setup') === 'welcome')
    await click(document.querySelector('[data-setup-skip]')!)
    await waitFor(() => !document.querySelector('[data-setup]'))
    expect(await db.outbox.count()).toBe(before)
    expect(readMethodMode(await db.userPrefs.get('me'))).toBe('companion')
    expect((await db.userPrefs.get('me'))?.first_run ?? '').toBe('')
    await r.unmount()
  })
})

describe('How you work link to Features (settings-rethink)', () => {
  it('links to General → Features and renders no feature switches', async () => {
    const r = await render(<HowYouWorkSection />)
    expect(r.container.querySelector('[data-open-features]')).not.toBeNull()
    expect(r.container.querySelector('[data-habits-switch]')).toBeNull()
    expect(r.container.querySelector('[data-time-sectors-switch]')).toBeNull()
    expect(r.container.querySelector('[data-objectives-switch]')).toBeNull()
    expect(r.container.querySelector('[data-energy-levels-switch]')).toBeNull()
    expect(r.container.querySelector('[data-billing-switch]')).toBeNull()
    expect(r.container.querySelector('[data-unlinked-mentions-switch]')).toBeNull()
    expect(r.container.querySelector('[data-formatting-button-switch]')).toBeNull()
    await r.unmount()
  })
})

describe('Formatting button (notes-toolbar-desktop D4)', () => {
  it('is on by default and writes user_prefs.formatting_toggle when turned off and on', async () => {
    const r = await render(<FeaturesSettings />)
    const sw = () => document.querySelector<HTMLButtonElement>('#formatting-button-switch')!
    await waitFor(() => !!sw())
    expect(sw().getAttribute('aria-checked')).toBe('true')
    await click(sw())
    await waitFor(async () => (await db.userPrefs.get('me'))?.formatting_toggle === 'off')
    await waitFor(() => sw().getAttribute('aria-checked') === 'false')
    await click(sw())
    await waitFor(async () => (await db.userPrefs.get('me'))?.formatting_toggle === 'on')
    await r.unmount()
  })
})

// workspace-feature-switches D3, features-one-list D3/D4: the workspace gates; Habits shows off, Objectives hides, the preferences stay.
describe('A feature the current workspace has off', () => {
  it('shows Habits off, hides Objectives and keeps the stored preferences', async () => {
    const { storeWorkspaces, switchTo } = await import('../../lib/workspaces')
    const ws = (id: string, extra = {}) => ({ id, name: id, icon: '', color: '', default: false, role: 'owner' as const, ownerId: 'u1', members: [], groups: [], ...extra })
    await db.userPrefs.put({ id: 'me', objectives: 'on', habits: 'on' } as never)
    await storeWorkspaces([ws('w-p', { default: true }), ws('w-fam', { features: { habits: false, 'reviews': false } })])
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!document.querySelector('[data-objectives-switch]') && !!document.querySelector('[data-habits-switch]'))
    await switchTo('w-fam')
    await waitFor(() => !document.querySelector('[data-objectives-switch]') && document.querySelector('#habits-switch')?.getAttribute('aria-checked') === 'false')
    expect(document.querySelector('[data-energy-levels-switch]')).not.toBeNull()
    const prefs = await db.userPrefs.get('me')
    expect([prefs?.objectives, prefs?.habits]).toEqual(['on', 'on'])
    await r.unmount()
  })
})

// Billing (OpenSpec change billable-tasks, design D3, D6).
describe('Billing on Features', () => {
  it('off by default; on shows the snippets, written without blanks or duplicates', async () => {
    const r = await render(<FeaturesSettings />)
    const sw = () => document.querySelector<HTMLElement>('[data-billing-switch] [role="switch"], [data-billing-switch] input')!
    await waitFor(() => !!sw())
    expect(document.querySelector('[data-billing-snippets]')).toBeNull()
    await click(sw())
    await waitFor(async () => (await db.userPrefs.get('me'))?.billing === 'on')
    await waitFor(() => !!document.querySelector('[data-billing-snippets]'))
    const field = document.querySelector<HTMLTextAreaElement>('[data-billing-snippets]')!
    await act(async () => field.focus())
    await type(field, 'Install updates\n\ninstall updates\nMisc. tests')
    await act(async () => field.blur())
    await waitFor(async () => (await db.userPrefs.get('me'))?.billing_snippets === 'Install updates\nMisc. tests')
    await r.unmount()
  })
})

// The energy level below Low (OpenSpec change own-energy-level, D2).
describe('One more level on Features', () => {
  const field = () => document.querySelector<HTMLInputElement>('#own-energy-field')
  it('shows only while Energy levels is on, and writes the trimmed name on Enter', async () => {
    const r = await render(<FeaturesSettings />)
    const sw = () => document.querySelector<HTMLElement>('[data-energy-levels-switch] [role="switch"], [data-energy-levels-switch] input')!
    await waitFor(() => !!sw())
    expect(field()).toBeNull()
    await click(sw())
    await waitFor(() => !!field())
    await type(field()!, '  Sick   day ')
    await act(async () => { field()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
    await waitFor(async () => (await db.userPrefs.get('me'))?.energy_own === 'Sick day')
    await r.unmount()
  })
  it('is not shown while its name cannot be decrypted', async () => {
    await db.userPrefs.put({ id: 'me', energy: 'on', energy_own: '', _e2ee: { raw: { energy_own: 'e2ee' } } } as never)
    const r = await render(<FeaturesSettings />)
    await waitFor(() => !!document.querySelector('[data-energy-levels-switch] [aria-checked="true"], [data-energy-levels-switch] input:checked'))
    expect(field()).toBeNull()
    await r.unmount()
  })
})
