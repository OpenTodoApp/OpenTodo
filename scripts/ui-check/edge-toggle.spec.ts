// The sidebar's edge toggle on a touch screen (OpenSpec change sidebar-edge-toggle, D3;
// pull request 2414 review): the circle stays 24 px instead of the 44 px every touch button
// gets, its target is 44 px tall and at least 24 px wide, and it covers neither Search beside
// the expanded sidebar, the workspace picture on the rail, nor the page header's first control,
// which starts after the page's 24 px gutter and its 1 px border.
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
        // The target: the circle and 10 px above and below it.
        target: [hits(cx, cy), hits(cx, r.top - 8), hits(cx, r.bottom + 8)],
        // Its extent along the row, scanned pixel by pixel.
        span: (() => { let a = cx, b = cx; while (hits(a - 1, cy)) a--; while (hits(b + 1, cy)) b++; return [a, b + 1] })(),
        // Where the page header's first control starts: the sidebar's edge, the 24 px gutter and the frame's border.
        page: aside.getBoundingClientRect().right + 25,
        own: own.length > 0 && own.every((h) => !h),
      }
    })
  })
  expect(m.map((s) => s.collapsed)).toEqual([false, true])
  for (const s of m) {
    expect(s.size).toEqual([24, 24])
    expect(s.target).toEqual([true, true, true])
    expect(s.span[1] - s.span[0]).toBeGreaterThanOrEqual(24)
    expect(s.span[1]).toBeLessThanOrEqual(s.page - 4)
    expect(s.own).toBe(true)
  }
})
