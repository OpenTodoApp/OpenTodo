// Text size at the largest step on a phone (OpenSpec change text-size, task 3.1; GitHub
// issue 1414; WCAG 1.4.4 Resize text): at 360 px with the root at 150 %, the shell's
// rows, tab bar and add button, a bottom sheet and the Appearance settings keep every
// control inside the viewport, no two controls overlap, the page never scrolls sideways,
// and each tab (an icon since calm-mobile, with its name for assistive technology) stays in
// the bar. The root scale is the one src/lib/textSize.ts writes.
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

/**
 * Each tab: its name (the tabs are icons since calm-mobile D2, so the name is the sr-only
 * label) and whether the tab sits inside the bar and the bar inside the viewport.
 */
function tabNames(page: Page) {
  return page.evaluate(() => {
    const bar = document.querySelector<HTMLElement>('[data-tab-bar]')!.getBoundingClientRect()
    const barInside = bar.left >= -0.5 && bar.right <= innerWidth + 0.5
    return [...document.querySelectorAll<HTMLElement>('[data-tab-bar] [data-tab]')].map((tab) => {
      const t = tab.getBoundingClientRect()
      const inside = barInside && t.left >= bar.left - 1 && t.right <= bar.right + 1 && t.top >= bar.top - 1 && t.bottom <= bar.bottom + 1
      return { name: tab.querySelector('[data-tab-label]')?.textContent ?? '', inside }
    })
  })
}

const NAMES = ['Inbox', 'Today', 'Upcoming', 'Projects']

test(`the tabs stay in the bar and the page title is whole at the largest text size at ${WIDTH} px`, async ({ page }) => {
  await open(page, 'screens-shell--list-only', '[data-tab-bar]')
  // The tabs are icons (calm-mobile D2): each keeps its whole name for assistive technology.
  const tabs = await tabNames(page)
  expect(tabs.map((t) => t.name), 'the four tabs are named').toEqual(NAMES)
  expect(tabs.filter((t) => !t.inside).map((t) => t.name), 'every tab stays inside the bar').toEqual([])
  const titles = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-phone-bar] [data-phone-title]')]
    .filter((s) => s.scrollWidth > s.clientWidth + 0.5).map((s) => s.textContent))
  expect(titles, 'the page title is whole').toEqual([])
})

test(`at 100 % every tab is named and in the bar at ${WIDTH} px`, async ({ page }) => {
  await open(page, 'screens-shell--list-only', '[data-tab-bar]', 1)
  const tabs = await tabNames(page)
  expect(tabs.map((t) => t.name)).toEqual(NAMES)
  expect(tabs.filter((t) => !t.inside).map((t) => t.name), 'every tab is in the bar').toEqual([])
})

// In every shipped language (GitHub issue 2213: Dutch "Vandaag" and "Binnenkort" ran into
// each other on a phone): at the narrow phone widths, at 100 % and at the largest step, each
// tab is named and stays in the bar.
// One test per language and width: a test that loaded the story for all twelve languages
// took about 40 s on CI, past the 30 s a test gets. Each test loads the story once, measures
// at 100 %, then sets the largest step as `open` does after load and measures again.
const LANGUAGES = ['ar', 'de', 'es', 'fr', 'it', 'ja', 'nl', 'pl', 'pt', 'ru', 'tr', 'zh']
for (const locale of LANGUAGES) for (const width of [360, 390]) {
  test(`in ${locale} every tab is named and stays in the bar at ${width} px, at 100 % and the largest text size`, async ({ page }) => {
    const out: string[] = []
    await open(page, 'screens-shell--list-only', '[data-tab-bar]', 1, locale, width)
    for (const scale of [1, LARGEST]) {
      if (scale !== 1) await rescale(page, scale)
      const tabs = await tabNames(page)
      expect(tabs, `${scale * 100} %: the four tabs are shown`).toHaveLength(4)
      for (const t of tabs) {
        if (!t.name) out.push(`${scale * 100} %: a tab has no name`)
        else if (!t.inside) out.push(`${scale * 100} %: ${t.name} runs out of the bar`)
      }
    }
    expect(out).toEqual([])
  })
}
