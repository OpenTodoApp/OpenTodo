// @vitest-environment happy-dom
import { act } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { render } from './test-utils'
import { DESKTOP_HEADER_QUERY, useMediaQuery } from './useMediaQuery'

afterEach(() => vi.unstubAllGlobals())

function ListLayout() {
  return <div>{useMediaQuery(DESKTOP_HEADER_QUERY) ? 'Desktop list' : 'Phone list'}</div>
}

it.each([true, false])('keeps the screen layout during print (desktop: %s)', async (desktop) => {
  const width = Object.assign(new EventTarget(), { matches: desktop })
  const print = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', (query: string) => query === 'print' ? print : width)

  const { container } = await render(<ListLayout />)
  const screenLayout = desktop ? 'Desktop list' : 'Phone list'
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
    width.matches = desktop
    print.dispatchEvent(new Event('change'))
  })
  expect(container.textContent).toBe(screenLayout)

  await act(async () => {
    width.matches = !desktop
    width.dispatchEvent(new Event('change'))
  })
  expect(container.textContent).toBe(desktop ? 'Phone list' : 'Desktop list')
})
