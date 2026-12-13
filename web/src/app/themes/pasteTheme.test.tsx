// @vitest-environment happy-dom
// Paste theme (theme-library D6, task 3.2): Cmd/Ctrl+V on Appearance with a theme
// link, a commented theme document or a VS Code theme; something else says so; a
// paste into a text field is the field's; when the clipboard cannot be read, a
// field to paste into. Nothing is uploaded, and only a choice in the sheet writes.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../lib/db'
import { resetDeviceId } from '../../lib/ops'
import { liveThemes } from '../../lib/theme/custom'
import { encodeThemeLink } from '../../lib/theme/link'
import type { ThemeDocument } from '../../lib/theme/format'
import nord from '../../lib/theme/builtin/nord.json'
import vscodeDark from '../../lib/theme/testdata/vscode/dark.json?raw'
import { click, render, waitFor } from '../../ui/test-utils'
import { AppearanceSection } from '../AppearanceSection'
import { openYourThemes } from '../../test/themeTabs'
import { navigate } from '../router'

const DARK = { ...(nord as unknown as ThemeDocument), id: 'harbour-dark', name: 'Harbour Dark' }
const q = <T extends Element = HTMLElement>(sel: string) => document.querySelector<T>(sel)

let requests = 0
beforeEach(async () => {
  await db.delete()
  await db.open()
  resetDeviceId()
  localStorage.clear()
  navigate({ view: 'settings', section: 'appearance', page: 'theme' })
  requests = 0
  vi.stubGlobal('fetch', vi.fn(async () => { requests++; return new Response('{}', { status: 404 }) }))
})
afterEach(() => vi.unstubAllGlobals())

/** A paste of `text` on `target`, as the browser sends it. */
function paste(target: EventTarget, text: string): Event {
  const e = new Event('paste', { bubbles: true, cancelable: true })
  Object.defineProperty(e, 'clipboardData', { value: { getData: (type: string) => (type === 'text/plain' ? text : '') } })
  target.dispatchEvent(e)
  return e
}

async function appearance() {
  const r = await render(<AppearanceSection />)
  await openYourThemes()
  await waitFor(() => !!q('[data-theme-paste]'), 'Your themes')
  return r
}

describe('Paste theme', () => {
  it('a pasted theme link opens the sheet, and Add and use keeps the theme and sets the dark side', async () => {
    const r = await appearance()
    paste(document.body, await encodeThemeLink([DARK], 'https://open-todo.app/themes/harbour/'))
    await waitFor(() => !!q('[data-add-theme-sheet]'), 'the sheet')
    expect(await db.outbox.count()).toBe(0)
    await click(q('[data-add-theme-use]')!)
    await waitFor(async () => liveThemes(await db.themes.toArray()).length === 1, 'the theme kept')
    const [theme] = liveThemes(await db.themes.toArray())
    expect(theme.doc.name).toBe('Harbour Dark')
    expect((await db.userPrefs.get('me'))?.theme_dark).toBe(`user:${theme.id}`)
    expect(requests).toBe(0)
    await r.unmount()
  })

  it('a theme document with comments opens the sheet', async () => {
    const r = await appearance()
    paste(document.body, `// my theme\n${JSON.stringify(DARK, null, 2).replace('"name"', '/* shown */ "name"')}`)
    await waitFor(() => !!q('[data-add-theme="dark"]'), 'the sheet')
    expect(q('[data-add-theme="dark"]')!.textContent).toContain('Harbour Dark')
    await r.unmount()
  })

  it('a VS Code theme opens its import report', async () => {
    const r = await appearance()
    paste(document.body, vscodeDark)
    await waitFor(() => !!q('[data-vscode-report]'), 'the report')
    await r.unmount()
  })

  it('a shopping list says the clipboard holds no theme and writes nothing', async () => {
    const r = await appearance()
    paste(document.body, 'milk\neggs\nbread')
    await waitFor(() => document.body.textContent!.includes('The clipboard holds no theme.'), 'the message')
    expect(q('[data-add-theme-sheet]')).toBeNull()
    expect(await db.outbox.count()).toBe(0)
    await r.unmount()
  })

  it('a damaged link says so', async () => {
    const r = await appearance()
    const link = await encodeThemeLink([DARK], 'https://open-todo.app/themes/harbour/')
    paste(document.body, link.slice(0, link.length - 40))
    await waitFor(() => document.body.textContent!.includes('The theme link is incomplete.'), 'the message')
    await r.unmount()
  })

  it('a paste into a text field stays the field\'s', async () => {
    const r = await appearance()
    const field = document.createElement('input')
    q('[data-your-themes]')!.appendChild(field)
    const e = paste(field, await encodeThemeLink([DARK], 'https://x.test/theme'))
    // The listener leaves the event alone, so it decodes nothing: no sheet can follow.
    expect(e.defaultPrevented).toBe(false)
    expect(q('[data-add-theme-sheet]')).toBeNull()
    await r.unmount()
  })

  it('the button reads the clipboard, and opens a field to paste into when it may not', async () => {
    const link = await encodeThemeLink([DARK], 'https://x.test/theme')
    const readText = vi.fn(async () => link)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { readText } })
    const r = await appearance()
    await click(q('[data-theme-paste]')!)
    await waitFor(() => !!q('[data-add-theme-sheet]'), 'the sheet')
    await click(q('[data-add-theme-cancel]')!)
    readText.mockRejectedValueOnce(new Error('NotAllowedError'))
    await click(q('[data-theme-paste]')!)
    await waitFor(() => !!q('[data-paste-theme-field]'), 'the paste field')
    paste(q('[data-paste-theme-field]')!, link)
    await waitFor(() => !!q('[data-add-theme-sheet]'), 'the sheet from the field')
    await r.unmount()
  })
})
