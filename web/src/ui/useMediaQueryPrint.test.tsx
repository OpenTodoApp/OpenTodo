// @vitest-environment happy-dom
// GitHub issue #2422: printing lays the page out at the paper's width; while it prints, a
// width query keeps its on-screen value, so the layout does not switch mid-print and leave
// blank pages. After printing, the live value is read again.
import { act } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { render } from './test-utils'
import { useMediaQuery } from './useMediaQuery'

let wide = false
const listeners = new Set<() => void>()
vi.stubGlobal('matchMedia', (q: string) => ({
  media: q,
  get matches() { return q === 'print' ? false : wide },
  addEventListener: (_: string, f: () => void) => listeners.add(f),
  removeEventListener: (_: string, f: () => void) => listeners.delete(f),
}))
afterEach(() => { wide = false })

function Probe() {
  return <span data-wide={String(useMediaQuery('(min-width: 48rem)'))} />
}
const shown = () => document.querySelector('[data-wide]')!.getAttribute('data-wide')

it('keeps the on-screen value while printing and reads the live one after', async () => {
  const r = await render(<Probe />)
  expect(shown()).toBe('false')
  await act(async () => { window.dispatchEvent(new Event('beforeprint')) })
  wide = true
  await act(async () => { for (const f of listeners) f() })
  expect(shown()).toBe('false')
  await act(async () => { window.dispatchEvent(new Event('afterprint')) })
  expect(shown()).toBe('true')
  await r.unmount()
})
