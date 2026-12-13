// @vitest-environment happy-dom
// The Android app lock (OpenSpec change android-app-lock): the switch through the bridge
// (D1) and the Settings card, shown only where the shell lists `app-lock`.
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { appLock, type OpenTodoShell } from '../lib/shell'
import { AppLockSection, AppLockView } from './AppLockSettings'
import { render, waitFor } from '../ui/test-utils'

const calls: unknown[][] = []
let answer = 'off'
const shellWith = (capabilities: string[]): OpenTodoShell => (window.opentodoShell = {
  bridge: 1, platform: 'android', app: '1.21.0', capabilities,
  appLock: (...args: unknown[]) => { calls.push(args); if (args[0] === 'on' || args[0] === 'off') answer = args[0]; return answer },
})

beforeEach(() => {
  calls.length = 0
  answer = 'off'
})
afterEach(() => {
  delete window.opentodoShell
})

describe('the app lock', () => {
  it('reads and sets the state, only where the shell lists it', async () => {
    expect(await appLock('on')).toBeNull()
    shellWith([])
    expect(await appLock('on')).toBeNull()
    expect(calls).toEqual([])
    shellWith(['app-lock'])
    expect(await appLock()).toBe('off')
    expect(await appLock('on')).toBe('on')
    expect(await appLock('off')).toBe('off')
    expect(calls).toEqual([[], ['on'], ['off']])
  })

  it('a refused prompt leaves it off', async () => {
    shellWith(['app-lock'])
    window.opentodoShell!.appLock = () => 'off'
    expect(await appLock('on')).toBe('off')
  })

  it('the card shows only in the shell, with the switch', async () => {
    expect(renderToStaticMarkup(<AppLockSection />)).toBe('')
    const off = renderToStaticMarkup(<AppLockView state="off" busy={false} onToggle={() => {}} />)
    expect(off).toContain('App lock')
    expect(off).toContain('aria-checked="false"')
    expect(renderToStaticMarkup(<AppLockView state="on" busy={false} onToggle={() => {}} />)).toContain('aria-checked="true"')
    shellWith(['app-lock', 'links'])
    const { container, unmount } = await render(<AppLockSection />)
    const sw = () => container.querySelector('[role="switch"]')
    await waitFor(() => sw()?.getAttribute('aria-checked') === 'false' && !sw()?.hasAttribute('disabled'), 'the switch off and enabled')
    ;(sw() as HTMLElement).click()
    await waitFor(() => sw()?.getAttribute('aria-checked') === 'true', 'the switch on')
    expect(calls).toEqual([[], ['on']])
    unmount()
  })
})
