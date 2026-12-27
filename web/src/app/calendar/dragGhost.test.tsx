// @vitest-environment happy-dom
// The ghost of a resize names its times and length whatever the title (GitHub issue
// 2938): the time line comes first and the title gets only the lines that fit under
// it, so resizing a task with a long title still shows where it would end.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { setDateTime } from '../../lib/dates'
import { render } from '../../ui/test-utils'
import { DragGhost, GHOST_TIME_LINE_FROM, ReplanGhost } from './DayColumn'
import { PX_PER_MIN } from './grid'

const LONG = 'Prepare the quarterly report for the whole team'

beforeEach(() => setDateTime({ date_format: 'day-month', time_format: '24h', week_start: 'mon' }, { order: 'DM', hour12: false, weekStart: 1 }))
afterEach(() => setDateTime({ date_format: 'system', time_format: 'system', week_start: 'system' }))

async function ghost(length: number, resize = true) {
  const r = await render(<DragGhost preview={{ id: 'drag-ghost', start: 9 * 60, length, title: LONG, resize }} />)
  const el = r.container.querySelector<HTMLElement>('[data-ghost]')!
  return { r, el, time: el.querySelector('[data-ghost-time]')?.textContent ?? null }
}

describe('DragGhost', () => {
  it('shows the start, end and length of a resize under a long title', async () => {
    const { r, time } = await ghost(90)
    expect(time).toBe('09:00–10:301h 30m')
    await r.unmount()
  })

  it('keeps the time line and fits the title under it, at every resize length', async () => {
    for (let length = 15; length <= 240; length += 15) {
      const { r, el, time } = await ghost(length)
      const height = parseFloat(el.style.height)
      expect(el.className).toContain('overflow-hidden')
      if (height < GHOST_TIME_LINE_FROM) {
        expect(el.textContent).toBe(`09:00 ${LONG}`)
        await r.unmount()
        continue
      }
      expect(time).toMatch(/^09:00–\d\d:\d\d/)
      const title = el.querySelector<HTMLElement>('[data-ghost-title]')
      const lines = title ? Number(title.style.webkitLineClamp || 1) : 0
      // 2 px edges and 2 px padding above and below, the 16 px time line, 18 px title lines.
      expect(8 + 16 + lines * 18).toBeLessThanOrEqual(height)
      if (height >= 8 + 16 + 18) expect(lines).toBeGreaterThanOrEqual(1)
      await r.unmount()
    }
    expect(15 * PX_PER_MIN).toBeLessThan(GHOST_TIME_LINE_FROM)
  })

  it('names no length while a block is moved', async () => {
    const { r, time } = await ghost(60, false)
    expect(time).toBe('09:00–10:00')
    await r.unmount()
  })
})

describe('ReplanGhost', () => {
  it('keeps short ghosts on one truncated row so titles never wrap out of sight', async () => {
    const r = await render(<ReplanGhost ghost={{ id: 'replan-ghost:1', start: 7 * 60 + 45, length: 15, title: 'Eat Custard Apple', hue: 'green' }} />)
    const el = r.container.querySelector<HTMLElement>('[data-replan-ghost="replan-ghost:1"]')!
    expect(el.className).toContain('flex')
    expect(el.className).toContain('items-center')
    const spans = el.querySelectorAll('span')
    expect(spans[0].textContent).toBe('07:45')
    expect(spans[0].className).toContain('shrink-0')
    expect(spans[1].textContent).toBe('Eat Custard Apple')
    expect(spans[1].className).toContain('truncate')
    expect(spans[1].className).toContain('min-w-0')
    await r.unmount()
  })

  it('keeps taller ghosts on the standard wrapping layout', async () => {
    const r = await render(<ReplanGhost ghost={{ id: 'replan-ghost:2', start: 10 * 60, length: 60, title: LONG, hue: 'blue' }} />)
    const el = r.container.querySelector<HTMLElement>('[data-replan-ghost="replan-ghost:2"]')!
    expect(el.className).not.toContain('flex items-center')
    expect(el.textContent).toBe(`10:00 ${LONG}`)
    await r.unmount()
  })
})
