// @vitest-environment happy-dom
// GitHub issue 3537: on an iPad mini (744 px, Native screens off) the add button sits at the
// bottom edge, and a panel above it was under the on-screen keyboard. Below 768 px quick add
// is a bottom sheet, which sits above the keyboard (--vv-bottom); from 768 px up a panel.
import 'fake-indexeddb/auto'
import { useRef } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { minWidthPx, render, waitFor } from '../ui/test-utils'
import { QuickAddSheet } from './QuickAddSheet'

function Harness() {
  const anchor = useRef<HTMLButtonElement>(null)
  return <><button ref={anchor}>+</button><QuickAddSheet open onClose={() => {}} anchor={anchor} route={{ view: 'inbox' }} /></>
}

const width = (px: number) => vi.stubGlobal('matchMedia', (q: string) => ({
  matches: minWidthPx(q) <= px, media: q, onchange: null,
  addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false,
}))

afterEach(() => { vi.unstubAllGlobals() })

describe('quick add sheet and the keyboard', () => {
  it('is a bottom sheet on a 744 px iPad mini', async () => {
    width(744)
    await render(<Harness />)
    await waitFor(() => !!document.querySelector('[data-quick-add-sheet]'), 'the sheet')
    expect(document.querySelector('[data-overlay="sheet"] [data-quick-add-sheet]')).toBeTruthy()
  })

  it('is a panel beside its button from 768 px up', async () => {
    width(1024)
    await render(<Harness />)
    await waitFor(() => !!document.querySelector('[data-quick-add-sheet]'), 'the panel')
    expect(document.querySelector('[data-overlay="popover"] [data-quick-add-sheet]')).toBeTruthy()
  })
})
