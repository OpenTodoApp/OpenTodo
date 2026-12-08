// The `quick-add` view's time budget (native-quick-add task 1.5): the preview for a
// 120-character line, with 40 projects and 20 labels, stays under 2 ms of CPU. It runs on each
// keystroke of the native sheet, so it must stay well inside a frame; as the host does, the
// date choices' words are kept between keystrokes (`phrases`), and each keystroke changes the line.
//
// Measured as this thread's CPU time, the median of seven runs (listView.perf.test.ts).
import { describe, expect, it } from 'vitest'
import { resolveDateTime } from '../../lib/dates'
import { quickAddPreview, type QuickAddInput } from './quickAddView'

const TODAY = '2026-10-22'
const cpuMs = () => {
  const { user, system } = process.threadCpuUsage()
  return (user + system) / 1000
}
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1]

const projects = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, name: `Project ${i}`, color: '#2563eb' }))
const labels = Array.from({ length: 20 }, (_, i) => ({ id: `l${i}`, name: `label${i}` }))
const text = 'Call Sam about the quarterly report and the budget review for the new office tomorrow 9 p1 #Project 7 @label3 @label12 o'
const input: QuickAddInput = {
  line: { text, caret: text.length, route: '/' }, phrases: new Map(),
  context: { today: TODAY, now: '08:00', languages: ['en'], projects, weekStart: 1 },
  projects, labels, today: TODAY,
  dateTime: resolveDateTime({ date_format: 'iso', time_format: '24h', week_start: 'mon' }),
  locked: false,
}

describe('the quick-add view', () => {
  it('takes under 2 ms of CPU for a 120-character line', () => {
    for (let i = 0; i < 20; i++) quickAddPreview(input)
    const ms = median(Array.from({ length: 7 }, () => {
      // Twenty previews a run: one is shorter than the CPU clock's tick.
      const t0 = cpuMs()
      for (let i = 0; i < 20; i++) quickAddPreview({ ...input, line: { ...input.line, text: text.slice(0, 100 + i) } })
      return (cpuMs() - t0) / 20
    }))
    expect(text.length).toBe(120)
    expect(quickAddPreview(input).chips.length).toBeGreaterThan(3)
    expect(ms, `${ms.toFixed(2)} ms for a 120-character line`).toBeLessThan(2)
  }, 60_000)
})
