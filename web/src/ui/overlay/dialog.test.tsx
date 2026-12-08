import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Dialog, DialogFooter } from './Dialog'
import { ToastRegion } from './Toasts'

describe('Dialog', () => {
  it('renders a labelled modal with a pinned header and a close button before the content', () => {
    const html = renderToStaticMarkup(<Dialog title="Rename view" onClose={() => {}}><input aria-label="View name" /></Dialog>)
    expect(html).toContain('role="dialog"')
    expect(html).toContain('aria-modal="true"')
    expect(html).toContain('data-overlay="dialog"')
    expect(html).toContain('sticky top-0')
    // The overlay scrolls (iOS Safari), the card is full screen below 640 px.
    expect(html).toContain('overflow-y-auto overscroll-contain')
    expect(html).toContain('min-h-full w-full')
    const close = html.indexOf('data-overlay-close')
    expect(close).toBeGreaterThan(-1)
    expect(close).toBeLessThan(html.indexOf('View name'))
    // aria-labelledby points at the title.
    const id = /aria-labelledby="([^"]+)"/.exec(html)?.[1]
    expect(id).toBeTruthy()
    expect(html).toContain(`id="${id}"`)
  })

  it('uses an explicit label and the alertdialog role when asked', () => {
    const html = renderToStaticMarkup(<Dialog title={<b>Share</b>} label="Share Home" role="alertdialog" onClose={() => {}}>x</Dialog>)
    expect(html).toContain('role="alertdialog"')
    expect(html).toContain('aria-label="Share Home"')
  })
})

describe('DialogFooter', () => {
  it('keeps its actions in source order at the end of the line, wrapping when they do not fit', () => {
    const html = renderToStaticMarkup(<DialogFooter className="mt-4" data-x=""><button>Cancel</button><button type="submit">Save</button></DialogFooter>)
    expect(html).toBe('<div class="flex flex-wrap justify-end gap-2 mt-4" data-x=""><button>Cancel</button><button type="submit">Save</button></div>')
  })
})

describe('Dialog placement (lean-chrome D3)', () => {
  it('palette fills the screen below 640 px as a column that ends above the keyboard, and hugs its content from 640 px (GitHub issue: palette gap)', () => {
    const html = renderToStaticMarkup(<Dialog title="Search" onClose={() => {}} placement="palette">x</Dialog>)
    const card = /<div[^>]*data-overlay="dialog"[^>]*>/.exec(html)![0]
    for (const c of ['max-sm:flex', 'max-sm:h-full', 'max-sm:flex-col', 'sm:h-fit']) expect(card).toContain(c)
    const body = /<div[^>]*data-overlay-body[^>]*>/.exec(html)![0]
    for (const c of ['max-sm:flex', 'max-sm:min-h-0', 'max-sm:flex-1', 'max-sm:flex-col', 'pb-[var(--safe-bottom)]']) expect(body).toContain(c)
    const root = /<div[^>]*data-overlay-root[^>]*>/.exec(html)![0]
    expect(root).toContain('bottom:var(--vv-bottom, 0px)')
  })

  it('center is a full-screen card below 640 px that enters with the dialog motion from 640 px (motion-v2)', () => {
    const html = renderToStaticMarkup(<Dialog title="Rename" onClose={() => {}}>x</Dialog>)
    expect(html).toContain('class="h-fit min-h-full w-full bg-surface outline-none sm:surface-overlay sm:my-auto sm:min-h-0 dialog-card sm:max-w-sm"')
    expect(html).toContain('pt-[var(--safe-top)]')
    expect(html).not.toContain('data-placement')
    expect(html).toBe(renderToStaticMarkup(<Dialog title="Rename" onClose={() => {}} placement="center">x</Dialog>))
  })

  it('sheet is anchored to the bottom, at most two thirds high, rounded on top, and the centred card from 640 px', () => {
    const html = renderToStaticMarkup(<Dialog title="Start" onClose={() => {}} placement="sheet">x</Dialog>)
    const card = /<div[^>]*data-overlay="dialog"[^>]*>/.exec(html)![0]
    expect(card).toContain('data-placement="sheet"')
    for (const c of ['mt-auto', 'max-h-[66dvh]', 'rounded-t-card', 'overflow-y-auto', 'dialog-sheet', 'sm:my-auto', 'sm:max-h-none', 'sm:surface-overlay']) expect(card).toContain(c)
    expect(card).not.toContain('min-h-full')
    expect(html).toContain('var(--safe-bottom)')
  })

  it('side is a full-height sheet at the end edge from 640 px, full screen below, above the keyboard, with a pinned footer', () => {
    const html = renderToStaticMarkup(<Dialog title="Assistant" onClose={() => {}} placement="side" size="md" footer={<p>composer</p>} data-x>content</Dialog>)
    const card = /<div[^>]*data-overlay="dialog"[^>]*>/.exec(html)![0]
    for (const c of ['data-placement="side"', 'data-x="true"', 'h-full w-full', 'sm:max-w-md']) expect(card).toContain(c)
    expect(card).not.toContain('dialog-card')
    expect(html).toContain('justify-end')
    expect(html).toContain('--vv-bottom')
    expect(html).toContain('var(--safe-bottom)')
    expect(html.indexOf('data-overlay-close')).toBeLessThan(html.indexOf('content'))
    expect(html.indexOf('content')).toBeLessThan(html.indexOf('composer'))
  })
})

describe('ToastRegion', () => {
  it('keeps toasts clear of the home indicator and the on-screen keyboard', () => {
    const html = renderToStaticMarkup(<ToastRegion live="assertive"><p>hi</p></ToastRegion>)
    expect(html).toContain('aria-live="assertive"')
    expect(html).toContain('var(--safe-bottom)')
    expect(html).toContain('--vv-bottom')
  })
})
