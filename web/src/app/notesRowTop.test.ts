// @vitest-environment happy-dom
// Where a long note's formatting row sticks (#2014, #3001).
import { afterEach, describe, expect, it } from 'vitest'
import { rowTop } from './notesRowTop'

const tall = (el: HTMLElement, px: number) => Object.defineProperty(el, 'offsetHeight', { value: px, configurable: true })

function page(header: string): HTMLElement {
  document.body.innerHTML = `<div data-scroller style="overflow-y: auto; padding-top: 12px"><div data-page-body>${header}<div data-form><div class="notes-frame"></div></div></div></div>`
  return document.querySelector<HTMLElement>('.notes-frame')!
}

afterEach(() => { document.body.innerHTML = '' })

describe('rowTop', () => {
  it('sits right under the page header that sticks', () => {
    const frame = page('<header data-page-header style="position: sticky; top: 0px"></header>')
    tall(document.querySelector<HTMLElement>('[data-page-header]')!, 56)
    expect(rowTop(frame)).toBe(56)
  })

  it('sits under the phone header', () => {
    const frame = page('<header data-phone-header style="position: sticky; top: 4px"></header>')
    tall(document.querySelector<HTMLElement>('[data-phone-header]')!, 48)
    expect(rowTop(frame)).toBe(52)
  })

  // A docked panel: no page header, a scroller with top padding the row would leave as a gap.
  it('takes back the scroller\'s top padding when nothing sticks above it', () => {
    const frame = page('<header data-page-header style="position: static"></header>')
    expect(rowTop(frame)).toBe(-12)
  })
})
