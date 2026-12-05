// @vitest-environment happy-dom
// The phone row's height (OpenSpec change phone-row-density, appearance-preferences
// "Density preference"): 48 px with a one-line title, 44 px in Compact, never under the
// 44 px target size; the check, the fold and the end cell are the row's height.
import { describe, expect, it } from 'vitest'
import { createRoot } from 'react-dom/client'
import { act } from 'react'
import css from '../index.css?raw'
import { PhoneRow } from './components/PhoneRow'

const px = (rem: string) => parseFloat(rem) * 16
// The declaration of `name` in the one-line rule for `selector`.
const value = (selector: string, name: string) => css.split('\n')
  .find((l) => l.startsWith(`${selector} {`) && l.includes(`${name}:`))
  ?.match(new RegExp(`${name}: ([^;]+);`))?.[1]

describe('the phone row and the density', () => {
  it('is 48 px tall in Comfortable and 44 px in Compact, never under 44 px', () => {
    expect(px(value(':root', '--phone-row')!)).toBe(48)
    expect(px(value(':root[data-density="compact"]', '--phone-row')!)).toBe(44)
    expect(value(':root', '--phone-row-pad')).toBe('calc((var(--phone-row) - 2rem) / 2)')
  })

  it('takes its height, and the height of its check, fold and end cell, from --phone-row', async () => {
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    await act(async () => root.render(
      <ul><PhoneRow row={{ id: 't', title: 'Task 1', priority: 4 }} onToggle={() => {}} onOpen={() => {}}
        fold={{ open: true, onToggle: () => {} }} end={<span />} /></ul>,
    ))
    const cls = (sel: string) => host.querySelector(sel)!.className
    expect(cls('[data-phone-check]')).toContain('h-(--phone-row)')
    expect(cls('[data-phone-check]')).toContain('py-(--phone-row-pad)')
    expect(cls('[data-phone-open]')).toContain('min-h-(--phone-row)!')
    expect(cls('[data-phone-fold-row]')).toContain('h-(--phone-row)')
    expect(cls('[data-phone-end]')).toContain('h-(--phone-row)')
    expect(host.innerHTML).not.toMatch(/\bh-14\b|min-h-14/)
    await act(async () => root.unmount())
    host.remove()
  })
})
