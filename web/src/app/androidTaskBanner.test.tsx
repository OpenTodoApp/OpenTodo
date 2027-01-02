// @vitest-environment happy-dom
import 'fake-indexeddb/auto'
import { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { handleShellUrl, pendingCompleteLink } from '../lib/shellActions'
import { click, render } from '../ui/test-utils'
import { AndroidTaskBanner, AndroidTaskPage } from './AndroidTaskBanner'

const android = 'Mozilla/5.0 (Linux; Android 15) Chrome/145.0.0.0 Mobile Safari/537.36'
const link = () => document.querySelector<HTMLAnchorElement>('a[href^="intent:"]')
const argument = () => new URL(link()!.href).searchParams.get('url')

beforeEach(() => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(android)
  history.replaceState(null, '', '/task/one')
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  history.replaceState(null, '', '/')
})

describe('Android browser task action', () => {
  it('only offers a link, dismisses in place and follows the current page', async () => {
    const page = (id?: string) => <AndroidTaskPage id={id}><input /></AndroidTaskPage>
    const { rerender } = await render(page('one'))
    const draft = document.querySelector('input')!
    draft.value = 'An unfinished comment'
    expect(link()?.closest('[role="region"]')).not.toBeNull()
    expect(link()?.textContent).toContain('Open in OpenTodo')
    expect(argument()).toBe(location.origin + '/task/one')
    expect(link()?.rel).toContain('noreferrer')
    await click(document.querySelector('[aria-label="Dismiss"]')!)
    expect(link()).toBeNull()
    expect(location.pathname).toBe('/task/one')
    expect(document.querySelector('input')?.value).toBe('An unfinished comment')
    history.replaceState(null, '', '/today')
    await rerender(page())
    expect(document.querySelector('input')).toBe(draft)
    expect(link()).toBeNull()
    history.replaceState(null, '', '/task/two?ignored=private')
    await rerender(page('two'))
    expect(argument()).toBe(location.origin + '/task/two')
  })

  it('keeps the completion flag across URL cleanup and puts one action inside the question', async () => {
    history.replaceState(null, '', '/task/one?complete=1&x=y')
    const view = <><AndroidTaskBanner /><AndroidTaskBanner confirming="one" /></>
    const { rerender } = await render(view)
    expect(argument()).toBe(location.origin + '/task/one?complete')
    let finish!: () => void
    const synced = new Promise<void>((ok) => { finish = ok })
    const opening = handleShellUrl(() => false, location, history, () => synced)
    expect(location.search).toBe('?x=y')
    await rerender(<><AndroidTaskBanner /><AndroidTaskBanner confirming="one" /></>)
    expect(argument()).toBe(location.origin + '/task/one?complete')
    await act(async () => { finish(); await opening })
    expect(pendingCompleteLink.get()).toBe('one')
    expect(document.querySelectorAll('a[href^="intent:"]')).toHaveLength(1)
    expect(link()?.closest('[role="region"]')).toBeNull()
    expect(argument()).toBe(location.origin + '/task/one?complete')
  })

  it('stays out of native shells, embedded web views and other browsers', async () => {
    const ua = vi.spyOn(navigator, 'userAgent', 'get')
    for (const agent of ['Mozilla/5.0 (iPhone) Safari/605.1', 'Mozilla/5.0 (X11; Linux) Chrome/145', 'Mozilla/5.0 (Linux; Android 12; wv) Chrome/145']) {
      ua.mockReturnValue(agent)
      const { unmount } = await render(<AndroidTaskBanner />)
      expect(link(), agent).toBeNull()
      await unmount()
    }
    ua.mockReturnValue(android)
    vi.stubGlobal('opentodoShell', { bridge: 1, platform: 'android', capabilities: [] })
    await render(<AndroidTaskBanner />)
    expect(link()).toBeNull()
  })
})
