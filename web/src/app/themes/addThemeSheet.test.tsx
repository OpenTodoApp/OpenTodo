// @vitest-environment happy-dom
// The Add theme sheet (theme-library D4, task 2.2): each theme with its name,
// author and kind; Add and use, Add, Edit first on the side shown, Cancel and
// Escape; at the limit only Cancel is left.
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import nord from '../../lib/theme/builtin/nord.json'
import latte from '../../lib/theme/builtin/catppuccin-latte.json'
import type { LiveTheme } from '../../lib/theme/custom'
import type { ThemeDocument } from '../../lib/theme/format'
import { click, key, render } from '../../ui/test-utils'
import { AddThemeSheet } from './AddThemeSheet'

const LIGHT = { ...(latte as unknown as ThemeDocument), id: 'harbour-light', name: 'Harbour Light', author: 'A. Painter' }
const DARK = { ...(nord as unknown as ThemeDocument), id: 'harbour-dark', name: 'Harbour Dark', author: 'A. Painter' }
const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)
const live = (id: string, doc: ThemeDocument): LiveTheme => ({ id, doc: { ...doc, id }, position: 0, created_at: 0, deleted_at: null, _clock: {} } as LiveTheme)

async function sheet(docs: ThemeDocument[], themes: LiveTheme[] = [], side: 'light' | 'dark' = 'light') {
  const calls: string[] = []
  const r = await render(<AddThemeSheet docs={docs} themes={themes} side={side}
    onAdd={(use) => { calls.push(use ? 'add-and-use' : 'add') }} onEdit={(d) => { calls.push(`edit:${d.id}`) }} onCancel={() => { calls.push('cancel') }} />)
  return { calls, r }
}

describe('the Add theme sheet', () => {
  it('shows a pair with name, author and kind, and offers Add and use and Add', async () => {
    const { calls, r } = await sheet([LIGHT, DARK])
    expect(q('[data-add-theme="light"]')!.textContent).toContain('Harbour Light')
    expect(q('[data-add-theme="light"]')!.textContent).toContain('A. Painter')
    expect(q('[data-add-theme="dark"]')!.textContent).toContain('Dark')
    expect(document.body.textContent).toContain('Add these themes?')
    await click(q('[data-add-theme-use]')!)
    await click(q('[data-add-theme-add]')!)
    expect(calls).toEqual(['add-and-use', 'add'])
    await r.unmount()
  })

  it('Edit first opens the theme of the side shown', async () => {
    const { calls, r } = await sheet([LIGHT, DARK], [], 'dark')
    await click(q('[data-add-theme-edit]')!)
    expect(calls).toEqual(['edit:harbour-dark'])
    await r.unmount()
  })

  it('Cancel and Escape close without anything else', async () => {
    const { calls, r } = await sheet([DARK])
    await click(q('[data-add-theme-cancel]')!)
    await key(document.activeElement ?? document, 'Escape')
    expect(calls.every((c) => c === 'cancel')).toBe(true)
    expect(calls.length).toBeGreaterThanOrEqual(1)
    await r.unmount()
  })

  it('says a theme is already kept', async () => {
    const { r } = await sheet([DARK], [live('mine', { ...DARK, name: 'My harbour' })], 'dark')
    expect(q('[data-add-theme="dark"]')!.textContent).toContain('Already in Your themes')
    await r.unmount()
  })

  it('at the limit leaves only Cancel and says why', async () => {
    const themes = Array.from({ length: 20 }, (_, i) => live(`t${i}`, { ...LIGHT, seeds: { ...LIGHT.seeds, accent: `#2050${(16 + i).toString(16)}` } }))
    const { calls, r } = await sheet([DARK], themes, 'dark')
    for (const sel of ['[data-add-theme-use]', '[data-add-theme-add]', '[data-add-theme-edit]']) expect(q<HTMLButtonElement>(sel)!.disabled).toBe(true)
    expect(document.body.textContent).toContain('You have 20 themes; delete one to add another.')
    await click(q('[data-add-theme-use]')!)
    expect(calls).toEqual([])
    await r.unmount()
  })
})
