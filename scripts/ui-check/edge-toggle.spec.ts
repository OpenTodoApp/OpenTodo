// The sidebar's edge toggle on a touch screen (OpenSpec change sidebar-edge-toggle, D3;
// pull request 2414 review): the circle stays 24 px instead of the 44 px every touch button
// gets, its 44 px target reaches toward the page, and neither covers Search beside the
// expanded sidebar nor the workspace picture on the rail.
import { expect, test } from '@playwright/test'
import { storyPath, waitForStory, watchStory } from './serve.mjs'

test.use({ hasTouch: true })
test.beforeEach(({ page }) => watchStory(page))

test('on touch the edge toggle keeps a 24 px circle and a target clear of the sidebar\'s controls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto(storyPath('screens-sidebar--edge-toggle', 'theme:light'))
  await page.locator('[data-sidebar-edge]').first().waitFor()
  await waitForStory(page)
  expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true)
  const m = await page.evaluate(() => {
    const at = (x: number, y: number) => document.elementFromPoint(x, y)
    return [...document.querySelectorAll<HTMLElement>('aside[data-sidebar]')].map((aside) => {
      const edge = aside.querySelector<HTMLElement>('[data-sidebar-edge]')!
      const r = edge.getBoundingClientRect()
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2
      const hits = (x: number, y: number) => !!at(x, y)?.closest('[data-sidebar-edge]')
      const header = aside.querySelector('[data-sidebar-header]')!
      // The sidebar's own controls in the header row: Search when expanded, the workspace picture on the rail.
      const own = [...header.querySelectorAll<HTMLElement>('[data-palette-button], [role="img"]')].map((el) => {
        const b = el.getBoundingClientRect()
        return [b.left + 1, b.right - 1].map((x) => hits(x, b.top + b.height / 2))
      }).flat()
      return {
        collapsed: edge.getAttribute('aria-expanded') === 'false',
        size: [Math.round(r.width), Math.round(r.height)],
        // The target, 44 × 44 px: the circle, 18 px further toward the page, 10 px above and below.
        target: [hits(cx, cy), hits(r.right + 16, cy), hits(cx, r.top - 8), hits(cx, r.bottom + 8)],
        own: own.length > 0 && own.every((h) => !h),
        // At most 3 px of it inside the sidebar beyond the circle.
        inside: hits(r.left - 5, cy),
      }
    })
  })
  expect(m.map((s) => s.collapsed)).toEqual([false, true])
  for (const s of m) {
    expect(s.size).toEqual([24, 24])
    expect(s.target).toEqual([true, true, true, true])
    expect(s.own).toBe(true)
    expect(s.inside).toBe(false)
  }
})
