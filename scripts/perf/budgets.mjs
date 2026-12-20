// The budgets of scripts/perf/budgets.json and the verdict of one setting's
// samples, shared by run.mjs, the docs check and internal/perf (which reads the
// same file and writes the same report shape).
import { readFileSync } from 'node:fs'

export const BUDGETS = new URL('./budgets.json', import.meta.url)

/** The browser reference workload's sample (reference.mjs) in a run's samples and report. */
export const BROWSER_REFERENCE_ID = 'browser-reference'

export function loadBudgets(path = BUDGETS) {
  return JSON.parse(readFileSync(path, 'utf8'))
}

export function median(xs) {
  const s = [...xs].sort((a, b) => a - b)
  const n = s.length
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2
}

const num = (x) => (x >= 100 ? Math.round(x) : Math.round(x * 10) / 10)

/**
 * The report of one setting: each metric with a limit there, its runs, median and
 * verdict. A metric with a limit and no sample fails (the benchmark lost it).
 * The failure reads like the nightly alert: "first sync, desktop, 41 s, budget 30 s".
 *
 * A time limit of a setting with a baseline in `browserReference` is relative to the
 * runner (perf-relative-browser-budgets D2), as the server's are (internal/perf): it is
 * multiplied by the median of the reference samples (`browser-reference`) over that
 * baseline, and never exceeds the limit times the backstop. The failure then also names
 * the limit on this runner: "..., budget 200 ms (230 ms on this runner)". Without a
 * baseline or a reference sample the limits stay absolute.
 */
export function evaluate(budgets, setting, samples, only = () => true) {
  const ref = budgets.browserReference
  const baseline = ref?.baselines?.[setting]
  const refRuns = samples[BROWSER_REFERENCE_ID] ?? []
  const scale = baseline > 0 && refRuns.length ? median(refRuns) / baseline : 0
  const metrics = []
  for (const m of budgets.metrics) {
    if (!only(m.id)) continue
    const limit = m.limits[setting]
    if (limit === undefined) continue
    const runs = samples[m.id] ?? []
    const out = { id: m.id, name: m.name, unit: m.unit, runs, median: 0, limit, ok: false }
    let bound = limit
    if (scale > 0 && ref.units.includes(m.unit)) bound = out.scaled = num(Math.min(limit * scale, limit * ref.backstop))
    if (runs.length === 0) out.failure = `${m.name}, ${setting}: not measured`
    else {
      out.median = num(median(runs))
      out.ok = out.median <= bound
      if (!out.ok) out.failure = `${m.name}, ${setting}, ${out.median} ${m.unit}, budget ${limit} ${m.unit}` + (out.scaled ? ` (${out.scaled} ${m.unit} on this runner)` : '')
    }
    metrics.push(out)
  }
  return scale > 0 ? { setting, scale: Math.round(scale * 1000) / 1000, metrics } : { setting, metrics }
}
