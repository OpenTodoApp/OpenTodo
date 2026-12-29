// Row alignment over the static workbench (GitHub issue 945): in the story Screens/Task
// row ImportedAlignment, rows that end with an origin (an issue, a page, a Trello card's
// icon) or with nothing keep their date and label cells in one column at 1280 and 768 px,
// and the phone row's date ends at one place at 390 px. No import id is shown or read out.
import { expect, test } from '@playwright/test'
import { storyPath, waitForStory, watchStory } from './serve.mjs'

test.beforeEach(({ page }) => watchStory(page))

const IMPORT_IDS = /dfc92cb10aed05a4|32dc159c4ebf721d|5f3a9c1e2b7d4a00/

for (const width of [1280, 768, 390]) {
  test(`imported rows line up at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto(storyPath('screens-task-row--imported-alignment', 'theme:light'))
    await page.locator('[data-alignment-list] > li[data-task-id]').first().waitFor()
    await waitForStory(page)
    const m = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('[data-alignment-list] > li[data-task-id]')]
      const box = (row: Element, sel: string) => {
        const el = row.querySelector(sel)
        const b = el?.getBoundingClientRect()
        return b && b.width > 0 ? { left: b.left, right: b.right } : null
      }
      const named = [...document.querySelectorAll('[data-alignment-list] [aria-label], [data-alignment-list] [title]')]
        .map((el) => `${el.getAttribute('aria-label') ?? ''} ${el.getAttribute('title') ?? ''}`)
      return {
        rows: rows.length,
        date: rows.map((r) => box(r, '[data-row-cell="date"]')),
        labels: rows.map((r) => box(r, '[data-row-cell="labels"]')),
        // textContent includes visually hidden text, which a screen reader reads.
        text: `${document.querySelector('[data-alignment-list]')!.textContent} ${named.join(' ')}`,
      }
    })
    expect(m.rows).toBe(6)
    expect(m.text).not.toMatch(IMPORT_IDS)
    const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs)
    const dates = m.date.filter((b) => b !== null)
    expect(dates).toHaveLength(6)
    if (width >= 768) {
      // The property column: the date and label cells start at one x on every row.
      const labels = m.labels.filter((b) => b !== null)
      expect(labels).toHaveLength(6)
      expect(spread(dates.map((b) => b.left))).toBeLessThanOrEqual(0.5)
      expect(spread(labels.map((b) => b.left))).toBeLessThanOrEqual(0.5)
    } else {
      // The phone row: the date ends the row at one x.
      expect(spread(dates.map((b) => b.right))).toBeLessThanOrEqual(0.5)
    }
  })
}

// The row grid (sidebar-brand-and-row-grid D2, D3): in the story Screens/Task row SlotGrid,
// rows with and without a label, an estimate or a date keep every slot in its column, the
// dates end at one x, and the title, the marks and every slot share the title's first baseline.
test('slots line up when values are missing, on the title\'s first baseline', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto(storyPath('screens-task-row--slot-grid', 'theme:light'))
  await page.locator('li[data-task-id]').first().waitFor()
  await waitForStory(page)
  const m = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('li[data-task-id]')]
    const cell = (row: Element, slot: string) => {
      const b = row.querySelector(`[data-row-cell="${slot}"]`)?.getBoundingClientRect()
      return b && b.width > 0 ? { left: b.left, right: b.right } : null
    }
    // The bottom of a text's first line box: equal bottoms at one size mean one baseline.
    const base = (el: Element | null) => {
      if (!el) return null
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
        acceptNode(n) {
          const parent = n.parentElement!
          return n.textContent!.trim() && !parent.closest('.sr-only') && getComputedStyle(parent).visibility === 'visible'
            ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP
        },
      })
      const n = walker.nextNode()
      if (!n) return null
      const r = document.createRange()
      r.selectNodeContents(n)
      return r.getClientRects()[0].bottom
    }
    return rows.map((r) => ({
      date: cell(r, 'date'), labels: cell(r, 'labels'), project: cell(r, 'project'),
      title: base(r.querySelector('[data-row-title]')),
      textBases: ['date', 'labels', 'project', 'estimate'].map((s) => base(r.querySelector(`[data-row-cell="${s}"]`))).filter((x) => x !== null) as number[],
      marks: base(r.querySelector('[data-row-marks] [data-row-counts]')),
    }))
  })
  const spread = (xs: number[]) => Math.max(...xs) - Math.min(...xs)
  const dates = m.map((r) => r.date).filter((b) => b !== null)
  expect(dates.length).toBeGreaterThanOrEqual(3)
  expect(spread(dates.map((b) => b.right))).toBeLessThanOrEqual(0.5)
  const labels = m.map((r) => r.labels).filter((b) => b !== null)
  expect(labels.length).toBeGreaterThanOrEqual(2)
  expect(spread(labels.map((b) => b.left))).toBeLessThanOrEqual(0.5)
  const projects = m.map((r) => r.project).filter((b) => b !== null)
  expect(spread(projects.map((b) => b.left))).toBeLessThanOrEqual(0.5)
  for (const r of m) {
    // The metadata size is a little smaller than the title's: its first line ends within a pixel and a half.
    for (const b of r.textBases) expect(Math.abs(b - r.title!)).toBeLessThanOrEqual(1.5)
    if (r.marks !== null) expect(Math.abs(r.marks - r.title!)).toBeLessThanOrEqual(1.5)
  }
})


// One line (row-and-add-field-on-one-line): every element on a task row's first line is centred
// on the title's line, in the property column (a row from 40 rem) and in a narrower row whose
// facts take a second line. A text's cap-height centre, and the centre of an icon, a dot, a chip,
// an avatar or the checkbox, stay within half a pixel of the title's cap-height centre, within a
// quarter on a screen with two or three device pixels to a CSS pixel (there the checkbox moves
// down a device pixel). A label with an emoji, drawn in a fallback font, keeps the row's height.
const ONE_LINE = ['every-metadata', 'project-icons', 'time-column', 'with-origins', 'imported-origins', 'labels', 'labels-and-project', 'read-only', 'chips', 'slot-grid']
for (const [scale, tolerance] of [[1, 0.5], [2, 0.25], [3, 0.25]] as const) {
  for (const wide of [true, false]) {
    test(`every element of a row's first line is centred on it, ${wide ? 'in the property column' : 'on a narrower row'}, at ${scale}x`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: scale })
      const page = await context.newPage()
      await watchStory(page)
      const off: string[] = []
      // SlotGrid's list is wide enough for the property column: it has no narrower row.
      for (const story of ONE_LINE.filter((s) => wide || s !== 'slot-grid')) {
        await page.goto(storyPath(`screens-task-row--${story}`, 'theme:light'))
        await page.locator('li[data-task-id]').first().waitFor()
        // The stories' lists are 42 rem wide, so a row is just under the property column's 40 rem.
        if (wide) await page.addStyleTag({ content: 'ul { max-width: none !important; }' })
        await waitForStory(page)
        off.push(...await page.evaluate(async ({ story, wide, tolerance }) => {
          const CAP = 0.727 // the cap height of the app's font, OpenTodo Inter, in em
          const R = (e: Element) => e.getBoundingClientRect()
          const frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          const baseline = (node: Node) => {
            const probe = document.createElement('span')
            probe.style.cssText = 'display:inline-block;width:0;height:0'
            node.parentNode!.insertBefore(probe, node)
            const y = R(probe).bottom
            probe.remove()
            return y
          }
          // Shown and not visually hidden (the assignee's name beside the avatar is read out only).
          const shown = (e: Element) => R(e).width > 0 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && getComputedStyle(e).clipPath === 'none'
          // The second line: the facts the column does not hold, and a narrower row's whole metadata line.
          const secondLine = (e: Element) => !!e.closest(wide ? '[data-row-rest]' : '[data-row-meta]')
          const rows = [...document.querySelectorAll('li[data-task-id]')].filter((row) =>
            getComputedStyle(row).containerName === 'row' // not a board card
            && (getComputedStyle(row.querySelector('[data-row-open]')!).display === 'grid') === wide)
          const out: string[] = rows.length ? [] : [`${story}: no row to check`]
          for (const row of rows) {
            const title = row.querySelector('[data-row-open] [data-row-title]')!
            const name = `${story} "${title.textContent!.slice(0, 24)}"`
            const chip = row.querySelector('[data-row-props] [data-label-chip] .truncate')
            if (story === 'labels-and-project' && wide && chip) {
              const height = R(row).height
              chip.textContent = `🏠 ${chip.textContent}`
              await frame()
              if (Math.abs(R(row).height - height) > 0.5) out.push(`${name}: an emoji label changes the row's height by ${(R(row).height - height).toFixed(2)} px`)
            }
            const walker = document.createTreeWalker(title, NodeFilter.SHOW_TEXT)
            let first: Node | null
            while ((first = walker.nextNode()) && !first.textContent!.trim());
            const centre = baseline(first!) - parseFloat(getComputedStyle(first!.parentElement!).fontSize) * CAP / 2
            const check = (what: string, y: number) => { if (Math.abs(y - centre) > tolerance) out.push(`${name}: ${what} ${(y - centre).toFixed(2)} px`) }
            const texts = document.createTreeWalker(row, NodeFilter.SHOW_TEXT)
            for (let n = texts.nextNode(); n; n = texts.nextNode()) {
              const parent = n.parentElement!
              if (!n.textContent!.trim() || title.contains(n) || parent.closest('svg, .sr-only') || secondLine(parent) || !shown(parent)) continue
              check(`"${n.textContent!.trim().slice(0, 12)}"`, baseline(n) - parseFloat(getComputedStyle(parent).fontSize) * CAP / 2)
            }
            for (const e of row.querySelectorAll('svg, [data-check-mark], [data-label-chip], [data-row-cell="project"] > :not(:last-child), [data-assignee] > :first-child')) {
              if (!shown(e) || secondLine(e) || e.closest('[data-row-expand], [data-row-grip]') || (e.tagName === 'svg' && (e.closest('[data-check-mark]') || e.parentElement!.closest('svg')))) continue
              const b = R(e)
              check(e.tagName === 'svg' ? `icon in ${e.parentElement!.getAttributeNames().find((a) => a.startsWith('data-')) ?? e.parentElement!.tagName}` : e.getAttributeNames().find((a) => a.startsWith('data-')) ?? e.tagName, b.top + b.height / 2)
            }
          }
          return out
        }, { story, wide, tolerance }))
      }
      await context.close()
      expect(off).toEqual([])
    })
  }
}
