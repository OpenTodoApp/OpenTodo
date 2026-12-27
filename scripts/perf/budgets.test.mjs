// docs/performance.md shows the limits of scripts/perf/budgets.json; this keeps the
// two equal (OpenSpec change performance-10k, "Published performance budgets"), and
// checks the verdict shared by the benchmark's reports. `make repo-check`.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { evaluate, loadBudgets, median } from './budgets.mjs'

const budgets = loadBudgets()
const page = readFileSync(new URL('../../docs/performance.md', import.meta.url), 'utf8')

// The column of each setting in the page's tables.
const COLUMNS = { desktop: 'Desktop', phone: 'Phone profile', 'device-android': 'Android', 'device-ios': 'iPhone', server: 'Server', pi4: 'Raspberry Pi 4' }

/** Every row of every table whose first cell starts with a `metric-id`: id -> {column: cell}. */
export function tableRows(markdown) {
  const rows = new Map()
  let header = null
  for (const line of markdown.split('\n')) {
    if (!line.startsWith('|')) { header = null; continue }
    const cells = line.split('|').slice(1, -1).map((c) => c.trim())
    if (cells.every((c) => /^-+$/.test(c))) continue
    if (!header) { header = cells; continue }
    const id = /^`([a-z0-9-]+)`/.exec(cells[0])?.[1]
    if (id) rows.set(id, Object.fromEntries(header.map((h, i) => [h, cells[i]])))
  }
  return rows
}

/** The differences between the budgets and the page, one line per metric and setting. */
export function differences(b, markdown) {
  const rows = tableRows(markdown)
  const out = []
  for (const m of b.metrics) {
    const row = rows.get(m.id)
    if (!row) { out.push(`${m.id}: not in docs/performance.md`); continue }
    if (row.Unit !== m.unit) out.push(`${m.id}: unit ${row.Unit} on the page, ${m.unit} in budgets.json`)
    for (const [setting, column] of Object.entries(COLUMNS)) {
      if (!(column in row)) continue
      const shown = row[column] === '—' ? undefined : Number(row[column].replace(/,/g, ''))
      if (shown !== m.limits[setting]) out.push(`${m.id}, ${setting}: ${row[column]} on the page, ${m.limits[setting] ?? '—'} in budgets.json`)
    }
  }
  for (const id of rows.keys()) if (!b.metrics.some((m) => m.id === id)) out.push(`${id}: on the page, not in budgets.json`)
  return out
}

test('docs/performance.md shows every budget of budgets.json', () => {
  assert.deepEqual(differences(budgets, page), [])
})

test('a raised budget without the page fails naming the metric', () => {
  const raised = structuredClone(budgets)
  raised.metrics.find((m) => m.id === 'search-keystroke').limits.desktop = 120
  assert.deepEqual(differences(raised, page), ['search-keystroke, desktop: 100 on the page, 120 in budgets.json'])
})

test('every metric has a unit, a name and limits in known settings', () => {
  const settings = new Set(Object.keys(budgets.settings))
  for (const m of budgets.metrics) {
    assert.ok(m.name && ['ms', 's', 'MB'].includes(m.unit), m.id)
    for (const s of Object.keys(m.limits)) assert.ok(settings.has(s), `${m.id}: ${s}`)
  }
  for (const s of budgets.gated) assert.ok(settings.has(s), s)
})

test('the verdict is the median of the runs against the limit', () => {
  assert.equal(median([3, 1, 2]), 2)
  assert.equal(median([4, 1, 2, 3]), 2.5)
  const r = evaluate(budgets, 'desktop', { 'first-sync': [40, 41, 45, 20, 50] })
  const sync = r.metrics.find((m) => m.id === 'first-sync')
  assert.equal(sync.ok, false)
  assert.equal(sync.failure, 'first sync, desktop, 41 s, budget 30 s')
  assert.match(r.metrics.find((m) => m.id === 'cold-start').failure, /not measured/)
})

// perf-relative-browser-budgets: the desktop and phone time limits follow the browser reference.
const relative = (baselines) => ({ ...structuredClone(budgets), browserReference: { baselines, backstop: 1.5, units: ['ms', 's'] } })

test('a slower runner gets a higher time limit', () => {
  const r = evaluate(relative({ phone: 20 }), 'phone', { 'browser-reference': [25, 24, 26], 'complete-task': [240, 230, 245] })
  assert.equal(r.scale, 1.25)
  const m = r.metrics.find((x) => x.id === 'complete-task')
  assert.equal(m.scaled, 250)
  assert.equal(m.ok, true)
})

test('a faster runner gets a lower time limit', () => {
  const r = evaluate(relative({ desktop: 10 }), 'desktop', { 'browser-reference': [5], 'cursor-move': [40] })
  const m = r.metrics.find((x) => x.id === 'cursor-move')
  assert.equal(m.scaled, 37.5)
  assert.equal(m.ok, false)
  assert.equal(m.failure, 'cursor move, p95, desktop, 40 ms, budget 75 ms (37.5 ms on this runner)')
})

test('a regression on a slow runner is caught by the backstop', () => {
  // The 3-4x first sync of #2326's history: a runner twice as slow is capped at 1.5 times.
  const r = evaluate(relative({ desktop: 10 }), 'desktop', { 'browser-reference': [20], 'first-sync': [50] })
  const m = r.metrics.find((x) => x.id === 'first-sync')
  assert.equal(m.scaled, 45)
  assert.equal(m.failure, 'first sync, desktop, 50 s, budget 30 s (45 s on this runner)')
})

test('memory, and a setting without a baseline or a reference sample, stay absolute', () => {
  const heap = evaluate(relative({ desktop: 10 }), 'desktop', { 'browser-reference': [20], 'js-heap': [160] }).metrics.find((x) => x.id === 'js-heap')
  assert.equal(heap.scaled, undefined)
  assert.equal(heap.failure, 'JS heap after the session, desktop, 160 MB, budget 150 MB')
  const noBaseline = evaluate(relative({ desktop: 10 }), 'phone', { 'browser-reference': [80], 'complete-task': [216] })
  assert.equal(noBaseline.scale, undefined)
  assert.equal(noBaseline.metrics.find((x) => x.id === 'complete-task').ok, false)
  const noSample = evaluate(relative({ desktop: 10 }), 'desktop', { 'cursor-move': [80] })
  assert.equal(noSample.metrics.find((x) => x.id === 'cursor-move').failure, 'cursor move, p95, desktop, 80 ms, budget 75 ms')
})

test('the browser reference baselines are in gated browser settings', () => {
  const ref = budgets.browserReference
  assert.ok(ref.backstop >= 1 && ref.backstop <= 2, 'backstop')
  for (const [s, v] of Object.entries(ref.baselines)) {
    assert.ok(['desktop', 'phone'].includes(s), s)
    assert.ok(v > 0, `${s}: ${v}`)
  }
})
