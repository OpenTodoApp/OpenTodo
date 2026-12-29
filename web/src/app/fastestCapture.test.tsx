// @vitest-environment happy-dom
// Settings → Capture → Fastest on this device (OpenSpec change fastest-capture): the ways of
// each device, their controls through the bridge, and the picture that follows the row.
import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { publishEncryption } from '../lib/e2ee'
import type { OpenTodoShell } from '../lib/shell'
import { render, waitFor } from '../ui/test-utils'
import { FastestCaptureSection } from './FastestCapture'
import { visibleEntries } from './settingsIndex'
import type { User } from '../lib/types'

const UA = {
  chrome: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
  firefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0',
  safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  phone: 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
}
const agent = (ua: string, touch = 0) => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua)
  Object.defineProperty(navigator, 'maxTouchPoints', { value: touch, configurable: true })
}
const shellWith = (over: Partial<OpenTodoShell>): OpenTodoShell => (window.opentodoShell = { bridge: 1, platform: 'android', app: '1.34.0', capabilities: [], ...over })

const open = () => render(<FastestCaptureSection />)
const ways = (c: Element) => [...c.querySelectorAll('[data-way]')].map((e) => e.getAttribute('data-way'))
const picture = (c: Element) => c.querySelector('[data-picture]')?.getAttribute('data-picture')
const button = (c: Element, name: string) => [...c.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)

beforeEach(() => agent(UA.phone))
afterEach(() => {
  delete window.opentodoShell
  publishEncryption({ enabled: false })
  vi.restoreAllMocks()
})

describe('Android', () => {
  const calls: string[] = []
  let state = 'off', answer = 'added'
  const android = (capabilities = ['quick-add-notification', 'add-tile', 'add-widget'], app = '1.34.0') => shellWith({
    app, capabilities,
    quickAddNotification: (json) => { const on = (JSON.parse(json) as { on?: boolean }).on; if (on !== undefined) state = on ? answer === 'denied' ? 'denied' : 'on' : 'off'; return state },
    addToPhone: (place) => { calls.push(place); return answer },
  })
  beforeEach(() => { calls.length = 0; state = 'off'; answer = 'added' })

  it('shows the notification, the tile and the widget, the first one in the picture', async () => {
    android()
    const { container, unmount } = await open()
    expect(ways(container)).toEqual(['notification', 'tile', 'widget'])
    expect(picture(container)).toBe('notification')
    expect(container.querySelector('[data-picture]')!.getAttribute('aria-hidden')).toBe('true')
    button(container, 'Home screen widget')!.click()
    await waitFor(() => picture(container) === 'widget', 'the picture of the widget')
    expect(calls).toEqual([])
    await unmount()
  })

  it('turns the notification on, also offline', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    const fetched = vi.spyOn(globalThis, 'fetch')
    android()
    const { container, unmount } = await open()
    const sw = () => container.querySelector<HTMLElement>('[role="switch"]')!
    await waitFor(() => !sw().hasAttribute('disabled'), 'the switch')
    sw().click()
    await waitFor(() => sw().getAttribute('aria-checked') === 'true', 'the switch on')
    expect(ways(container)).toEqual(['notification', 'tile', 'widget'])
    expect(fetched).not.toHaveBeenCalled()
    await unmount()
  })

  it('a refused permission leaves the switch off with a notice', async () => {
    answer = 'denied'
    android()
    const { container, unmount } = await open()
    const sw = () => container.querySelector<HTMLElement>('[role="switch"]')!
    await waitFor(() => !sw().hasAttribute('disabled'), 'the switch')
    sw().click()
    await waitFor(() => container.textContent!.includes('Android refused notifications for OpenTodo'), 'the notice')
    expect(sw().getAttribute('aria-checked')).toBe('false')
    await unmount()
  })

  it('a bridge that fails leaves the switch usable', async () => {
    android().quickAddNotification = () => Promise.reject(new Error('gone'))
    const { container, unmount } = await open()
    const sw = () => container.querySelector<HTMLElement>('[role="switch"]')!
    await waitFor(() => !sw().hasAttribute('disabled'), 'the switch')
    sw().click()
    await waitFor(() => !sw().hasAttribute('disabled'), 'the switch again')
    expect(sw().getAttribute('aria-checked')).toBe('false')
    await unmount()
  })

  it('asks the system for the tile and says it was added', async () => {
    android()
    const { container, unmount } = await open()
    button(container, 'Add: Quick settings tile')!.click()
    await waitFor(() => container.querySelector('[data-way="tile"]')!.textContent!.includes('Added'), 'Added')
    expect(calls).toEqual(['tile'])
    expect(picture(container)).toBe('tile')
    await unmount()
  })

  it('keeps the button after a refusal', async () => {
    answer = 'not-added'
    android()
    const { container, unmount } = await open()
    button(container, 'Add: Home screen widget')!.click()
    await waitFor(() => calls.length === 1 && !button(container, 'Add: Home screen widget')?.hasAttribute('aria-busy'), 'the button again')
    expect(container.querySelector('[data-way="widget"]')!.textContent).not.toContain('Added')
    await unmount()
  })

  it('shows the steps where the system cannot be asked, and no tile in an app without one', async () => {
    android(['quick-add-notification'])
    const first = await open()
    expect(button(first.container, 'Add: Quick settings tile')).toBeUndefined()
    button(first.container, 'Show me: Quick settings tile')!.click()
    await waitFor(() => first.container.querySelectorAll('ol li').length === 3, 'the steps')
    await first.unmount()
    android([], '1.28.0')
    const second = await open()
    expect(ways(second.container)).toEqual(['widget'])
    await second.unmount()
  })
})

describe('iPhone', () => {
  it('shows Siri, Control Center and the Lock Screen, with the steps', async () => {
    shellWith({ platform: 'ios', capabilities: ['capture'] })
    const { container, unmount } = await open()
    expect(ways(container)).toEqual(['siri', 'control', 'lock'])
    const show = () => button(container, 'Show me: Control Center')!
    expect(show().getAttribute('aria-expanded')).toBe('false')
    show().click()
    await waitFor(() => container.querySelector('ol')?.textContent!.includes('Add a Control') === true, 'the steps')
    expect(show().getAttribute('aria-expanded')).toBe('true')
    expect(picture(container)).toBe('control')
    await unmount()
  })

  it('shows nothing in an app without them', async () => {
    shellWith({ platform: 'ios', capabilities: ['reminders'] })
    const { container, unmount } = await open()
    expect(container.innerHTML).toBe('')
    await unmount()
  })
})

describe('a browser', () => {
  const links = (c: Element) => [...c.querySelectorAll('a')].map((a) => new URL(a.href).host)

  it('on a computer shows the extension of the browser and Buddy with their keys, and asks nobody', async () => {
    const fetched = vi.spyOn(globalThis, 'fetch')
    agent(UA.chrome)
    const chrome = await open()
    expect(ways(chrome.container)).toEqual(['extension', 'buddy'])
    expect([...chrome.container.querySelectorAll('kbd')].map((k) => k.textContent)).toEqual(['Alt+Shift+O', 'Ctrl+Shift+Space'])
    expect(links(chrome.container)).toEqual(['chromewebstore.google.com', 'open-todo.app'])
    await chrome.unmount()
    agent(UA.firefox)
    const firefox = await open()
    expect(links(firefox.container)[0]).toBe('addons.mozilla.org')
    await firefox.unmount()
    agent(UA.safari)
    const safari = await open()
    expect(ways(safari.container)).toEqual(['buddy'])
    expect(safari.container.querySelector('kbd')!.textContent).toBe('⌘⇧Space')
    await safari.unmount()
    expect(fetched).not.toHaveBeenCalled()
  })

  it('leaves Buddy out for an encrypted account', async () => {
    agent(UA.chrome)
    publishEncryption({ enabled: true })
    const { container, unmount } = await open()
    expect(ways(container)).toEqual(['extension'])
    await unmount()
  })

  it('on a phone or an iPad shows nothing', async () => {
    const phone = await open()
    expect(phone.container.innerHTML).toBe('')
    await phone.unmount()
    agent(UA.safari, 5)
    const ipad = await open()
    expect(ipad.container.innerHTML).toBe('')
    await ipad.unmount()
  })
})

it('the settings search finds only the ways of this device', () => {
  const found = () => visibleEntries({ role: 'member' } as User).filter((e) => e.cardId === 'fastest-capture').map((e) => e.rowKey ?? 'card')
  expect(found()).toEqual([])
  agent(UA.chrome)
  expect(found()).toEqual(['card', 'extension', 'buddy'])
})
