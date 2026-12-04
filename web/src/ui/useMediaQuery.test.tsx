// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { render } from './test-utils'
import { DESKTOP_HEADER_QUERY, useMediaQuery } from './useMediaQuery'

afterEach(() => vi.unstubAllGlobals())

function ListLayout() {
  return <div>{useMediaQuery(DESKTOP_HEADER_QUERY) ? 'Desktop list' : 'Phone list'}</div>
}

it.each([true, false])('keeps the layout during print and updates it on exit (started on desktop: %s)', async (desktop) => {
  const width = Object.assign(new EventTarget(), { matches: desktop })
  const print = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', (query: string) => query === 'print' ? print : width)

  const { container } = await render(<ListLayout />)
  const screenLayout = desktop ? 'Desktop list' : 'Phone list'
  const resizedLayout = desktop ? 'Phone list' : 'Desktop list'
  expect(container.textContent).toBe(screenLayout)

  await act(async () => {
    print.matches = true
    width.matches = !desktop
    width.dispatchEvent(new Event('change'))
    print.dispatchEvent(new Event('change'))
  })
  expect(container.textContent).toBe(screenLayout)

  await act(async () => {
    print.matches = false
    print.dispatchEvent(new Event('change'))
  })
  expect(container.textContent).toBe(resizedLayout)

  await act(async () => {
    width.matches = desktop
    width.dispatchEvent(new Event('change'))
  })
  expect(container.textContent).toBe(screenLayout)
})
