// The Appearance step's width (#3822): the icon grid is eight 36 px cells with 2 px
// gaps (302 px) inside three 4 px insets and its own scrollbar, and a section's
// colour row is 13 dots; the menus that hold the step are 240–288 px wide, so the
// step carries a width of its own instead of widening every menu list.
import { describe, expect, it } from 'vitest'
import { appearanceItem } from './objectMenu'

describe('appearanceItem', () => {
  it('gives a step with icons room for the grid and the colour row', () => {
    const item = appearanceItem({ colour: { value: null, none: true, pick: () => {} }, icon: { value: null, pick: () => {} } })
    expect(item.kind).toBe('step')
    if (item.kind === 'step') expect(item.step.width).toBe('sm:w-[22rem]')
  })

  it('leaves a colour-only step at the menu width', () => {
    const item = appearanceItem({ colour: { value: null, pick: () => {} } })
    if (item.kind === 'step') expect(item.step.width).toBeUndefined()
  })
})
