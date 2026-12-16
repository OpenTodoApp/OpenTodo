// Text size on a phone (WCAG 1.4.4): at 360 px and 150 % the shell, bottom sheet
// and Settings keep controls inside the viewport and free of overlap. The web
// tab bar keeps its icons inside their tabs and gives each tab an accessible name.
import { expect, test, type Page } from '@playwright/test'
import { storyPath, waitForStory, watchStory } from './serve.mjs'

test.beforeEach(({ page }) => watchStory(page))

const WIDTH = 360
const LARGEST = 1.5

const STORIES = [
  { name: 'the Inbox with the tab bar', id: 'screens-shell--list-only', ready: 'li[data-task-id]' },
  { name: 'a bottom sheet', id: 'ui-overlay--dialog-bottom', ready: '[role="dialog"]' },
  { name: 'Settings → Appearance', id: 'settings-app-appearance--default', ready: '#appearance-text-size-select' },
]

async function open(page: Page, id: string, ready: string, scale = LARGEST, locale = 'en', width = WIDTH) {
  await page.setViewportSize({ width, height: 740 })
  await page.goto(storyPath(id, `theme:light;locale:${locale}`))
  await page.locator(ready).first().waitFor()
  await waitForStory(page)
  // Once the story has settled, as the app's hook sets the scale after start.
  await rescale(page, scale)
}

/** Set the text scale on a settled story and wait until the layout has settled at it. */
async function rescale(page: Page, scale: number) {
  await page.evaluate((s) => { document.documentElement.style.setProperty('--ot-text-scale', String(s)) }, scale)
  await waitForStory(page)
  // Measure the settled layout: the new scale starts transitions sized in rem (the tab bar's
  // end inset, beside the add button, eases to its new place), and a box read mid-way
  // overlaps its neighbour. Finite animations only; a pulse that loops never ends.
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter((a) => Number.isFinite(Number(a.effect?.getComputedTiming().endTime)))
    .map((a) => a.finished.catch(() => {}))))
}

/** Every visible control: its box and a name for the failure message. */
function controls(page: Page) {
  return page.evaluate(() => {
    const sel = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="radio"], [role="tab"], [role="switch"], [role="menuitem"], [role="option"]'
    const out: { name: string; left: number; right: number; top: number; bottom: number; el: number; shown: boolean; fixed: boolean }[] = []
    const els = [...document.querySelectorAll<HTMLElement>(sel)]
    els.forEach((el, i) => {
      const b = el.getBoundingClientRect()
      const st = getComputedStyle(el)
      if (b.width < 1 || b.height < 1 || st.visibility === 'hidden' || el.closest('.sr-only, [aria-hidden="true"], [inert]')) return
      // A control in a sideways scroller (theme tiles) may sit beyond the edge on purpose.
      if (el.closest('[data-scroll-x]')) return
      // Shown: the control is what a tap at its centre reaches (a row scrolled under the tab bar is not).
      const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)
      const shown = !!hit && (el.contains(hit) || hit.contains(el))
      // On the fixed chrome (the tab bar, the add button), which the list scrolls under by design.
      let fixed = false
      for (let n: HTMLElement | null = el; n && !fixed; n = n.parentElement) fixed = getComputedStyle(n).position === 'fixed'
      out.push({ name: (el.getAttribute('aria-label') ?? el.textContent ?? el.tagName).trim().slice(0, 40) || el.tagName, left: b.left, right: b.right, top: b.top, bottom: b.bottom, el: i, shown, fixed })
    })
    const nested = new Set<string>()
    for (const a of out) for (const b of out) if (a !== b && els[a.el].contains(els[b.el])) nested.add(`${a.el}:${b.el}`)
    return { out, nested: [...nested], scrollWidth: document.documentElement.scrollWidth }
  })
}

for (const story of STORIES) {
  test(`${story.name} at the largest text size at ${WIDTH} px`, async ({ page }) => {
    await open(page, story.id, story.ready)
    expect(await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize))).toBeCloseTo(16 * LARGEST, 1)
    const { out, nested, scrollWidth } = await controls(page)
    expect(out.length).toBeGreaterThan(0)
    expect(scrollWidth, 'the page does not scroll sideways').toBeLessThanOrEqual(WIDTH)
    for (const c of out) {
      expect(c.left, `${c.name} starts inside the viewport`).toBeGreaterThanOrEqual(-0.5)
      expect(c.right, `${c.name} ends inside the viewport`).toBeLessThanOrEqual(WIDTH + 0.5)
    }
    const skip = new Set(nested)
    const shown = out.filter((c) => c.shown)
    const overlaps: string[] = []
    // Neighbouring rows' title targets meet by a few pixels at every size (2 px at 100 %); more is an overlap.
    const MEET = 4
    for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) {
      const a = shown[i], b = shown[j]
      if (a.fixed !== b.fixed || skip.has(`${a.el}:${b.el}`) || skip.has(`${b.el}:${a.el}`)) continue
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left)
      const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
      if (x > MEET && y > MEET) overlaps.push(`${a.name} / ${b.name}`)
    }
    expect(overlaps, 'no two controls overlap').toEqual([])
  })
}

/** The web tabs show icons, with names in the accessibility tree (calm-mobile). */
async function expectIconTabs(page: Page, expectedNames?: readonly string[]) {
  const tabs = page.locator('[data-tab-bar] [data-tab]')
  const ids = ['inbox', 'today', 'upcoming', 'projects']
  await expect(tabs).toHaveCount(ids.length)
  for (const [index, id] of ids.entries()) {
    const tab = tabs.nth(index)
    await expect(tab).toHaveAttribute('data-tab', id)
    const label = tab.locator('[data-tab-label]')
    await expect(label).toHaveClass('sr-only')
    const name = expectedNames?.[index] ?? (await label.textContent())?.trim() ?? ''
    expect(name, id + ' has a name').not.toBe('')
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    await expect(tab).toHaveAccessibleName(new RegExp('^' + escaped + '(?:\\s*,\\s*.+)?$'))
    const icon = tab.locator('[data-icon]')
    await expect(icon).toBeVisible()
    const hit = await tab.boundingBox()
    const box = await icon.boundingBox()
    if (!hit || !box) throw new Error(id + ' has no measurable tab or icon')
    expect(box.x).toBeGreaterThanOrEqual(hit.x - 1)
    expect(box.x + box.width).toBeLessThanOrEqual(hit.x + hit.width + 1)
    expect(box.y).toBeGreaterThanOrEqual(hit.y - 1)
    expect(box.y + box.height).toBeLessThanOrEqual(hit.y + hit.height + 1)
  }
}

const NAMES = ['Inbox', 'Today', 'Upcoming', 'Projects']

test('the tab icons and page title fit at the largest text size', async ({ page }) => {
  await open(page, 'screens-shell--list-only', '[data-tab-bar]')
  await expectIconTabs(page, NAMES)
  const titles = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-phone-bar] [data-phone-title]')]
    .filter((s) => s.scrollWidth > s.clientWidth + 0.5).map((s) => s.textContent))
  expect(titles, 'the page title is whole').toEqual([])
})

test('the four English tabs have accessible names at normal text size', async ({ page }) => {
  await open(page, 'screens-shell--list-only', '[data-tab-bar]', 1)
  await expectIconTabs(page, NAMES)
})

// Check both scales and widths in the languages that exercised the old visible labels.
const LANGUAGES = ['ar', 'de', 'es', 'fr', 'it', 'ja', 'nl', 'pl', 'pt', 'ru', 'tr', 'zh']
for (const locale of LANGUAGES) for (const width of [360, 390]) {
  test('the tab icons and names work in ' + locale + ' at ' + width + ' px', async ({ page }) => {
    await open(page, 'screens-shell--list-only', '[data-tab-bar]', 1, locale, width)
    await expectIconTabs(page)
    await rescale(page, LARGEST)
    await expectIconTabs(page)
  })
}
