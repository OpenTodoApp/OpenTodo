// Pure device-side goal progress, pace, chart series and period windowing
// (OpenSpec change goals, design D2). Works 100% offline from local rows.
import { addDaysISO, weekStartOf } from './dates'
import { dayStateOf } from './habitDay'
import { habitRowsOf, habitTarget, type HabitOptions } from './habits'
import type { Goal, GoalLink, GoalMetricEntry, Label, Project, Task } from './types'

export type GoalPeriod = 'week' | 'month' | 'quarter' | 'year' | 'whole'

export interface GoalEvalContext {
  goals: readonly Goal[]
  links: readonly GoalLink[]
  entries: readonly GoalMetricEntry[]
  tasks: readonly Task[]
  projects: readonly Project[]
  labels: readonly Label[]
  habitOpts?: HabitOptions
}

export interface GoalItemScore {
  id: string
  kind: 'habit' | 'project' | 'label' | 'metric' | 'subgoal'
  label: string
  score: number // 0..1
  weight: number
  detail: string
}

export interface GoalPoint {
  date: string
  progress: number
  expected: number
}

export interface GoalEvaluation {
  progress: number // 0..1
  expectedPace: number // 0..1
  onPace: boolean
  windowStart: string
  windowEnd: string
  items: GoalItemScore[]
  series: GoalPoint[]
}

const clamp01 = (n: number) => (Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0)

function daysBetween(a: string, b: string): number {
  const ta = Date.parse(`${a}T00:00:00Z`)
  const tb = Date.parse(`${b}T00:00:00Z`)
  return Math.round((tb - ta) / 86_400_000)
}

/** The calendar week, month, quarter or year containing today (the week from the week start setting), inside the goal's dates. */
export function periodWindow(goal: Pick<Goal, 'start_date' | 'target_date'>, period: GoalPeriod, today: string): { start: string; end: string } {
  const gStart = goal.start_date ?? today
  if (period === 'whole') return { start: gStart, end: goal.target_date ?? today }
  const d = new Date(`${today}T00:00:00Z`)
  let start = today
  let end = today
  if (period === 'week') {
    start = weekStartOf(today)
    end = addDaysISO(start, 6)
  } else if (period === 'month') {
    const y = d.getUTCFullYear()
    const m = d.getUTCMonth()
    start = `${y}-${String(m + 1).padStart(2, '0')}-01`
    const last = new Date(Date.UTC(y, m + 1, 0))
    end = last.toISOString().slice(0, 10)
  } else if (period === 'quarter') {
    const y = d.getUTCFullYear()
    const q = Math.floor(d.getUTCMonth() / 3)
    start = `${y}-${String(q * 3 + 1).padStart(2, '0')}-01`
    const last = new Date(Date.UTC(y, q * 3 + 3, 0))
    end = last.toISOString().slice(0, 10)
  } else if (period === 'year') {
    const y = d.getUTCFullYear()
    start = `${y}-01-01`
    end = `${y}-12-31`
  }
  // An ongoing goal (no target date) shows the whole period.
  const gEnd = goal.target_date ?? end
  const clampedStart = start < gStart ? gStart : start
  const clampedEnd = end > gEnd ? gEnd : end
  return { start: clampedStart, end: clampedEnd < clampedStart ? clampedStart : clampedEnd }
}

/** Share of completed habit periods kept between start and min(end, yesterday) — no carry-over, current period excluded. */
export function scoreHabitForGoal(
  series: Task,
  rows: readonly Task[],
  start: string,
  end: string,
  today: string,
  opts?: HabitOptions,
): { score: number; kept: number; total: number } {
  const cutoff = end < today ? end : addDaysISO(today, -1)
  if (cutoff < start) return { score: 0, kept: 0, total: 0 }

  const target = habitTarget(series)
  if (target) {
    // Group completed days into calendar weeks (Mon..Sun) or months; exclude any period containing `today`.
    const buckets = new Map<string, { kept: number; endsBeforeToday: boolean }>()
    const span = Math.min(daysBetween(start, cutoff), 730)
    for (let i = 0; i <= span; i++) {
      const date = addDaysISO(start, i)
      const d = new Date(`${date}T00:00:00Z`)
      let key: string
      let periodEnd: string
      if (target.period === 'week') {
        const dow = (d.getUTCDay() + 6) % 7
        const mon = addDaysISO(date, -dow)
        key = mon
        periodEnd = addDaysISO(mon, 6)
      } else {
        key = date.slice(0, 7)
        const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
        periodEnd = last.toISOString().slice(0, 10)
      }
      if (periodEnd >= today) continue // current period excluded until it ends
      const b = buckets.get(key) ?? { kept: 0, endsBeforeToday: true }
      const st = dayStateOf(series, rows, date, today, opts)
      if (st === 'done' || st === 'tiny') b.kept++
      buckets.set(key, b)
    }
    let keptPeriods = 0
    for (const b of buckets.values()) if (b.kept >= target.target) keptPeriods++
    const total = buckets.size
    return { score: total > 0 ? clamp01(keptPeriods / total) : 0, kept: keptPeriods, total }
  }

  let kept = 0
  let total = 0
  const span = Math.min(daysBetween(start, cutoff), 730)
  for (let i = 0; i <= span; i++) {
    const date = addDaysISO(start, i)
    const st = dayStateOf(series, rows, date, today, opts)
    if (st === 'done' || st === 'tiny') {
      kept++
      total++
    } else if (st === 'missed' || st === 'partial' || st === 'pending') {
      total++
    }
  }
  return { score: total > 0 ? clamp01(kept / total) : 0, kept, total }
}

/** Share of tasks in play that are completed: completed / (completed + open). */
export function scoreTasksForGoal(tasks: readonly Task[], predicate: (t: Task) => boolean): { score: number; done: number; total: number } {
  let done = 0
  let open = 0
  for (const t of tasks) {
    if (t.deleted_at || t.series_id || t.habit) continue
    if (!predicate(t)) continue
    if (t.completed_at) done++
    else open++
  }
  const total = done + open
  return { score: total > 0 ? clamp01(done / total) : 0, done, total }
}

/** Score a manual metric goal (total, latest, or running_average). */
export function scoreMetricForGoal(
  goal: Goal,
  entries: readonly GoalMetricEntry[],
  start: string,
  end: string,
): { score: number; detail: string } {
  const unit = goal.metric_unit ? ` ${goal.metric_unit}` : ''
  const live = entries
    .filter((e) => !e.deleted_at && e.goal_id === goal.id && e.date && e.date >= start && e.date <= end)
    .sort((a, b) => (a.date ?? '').localeCompare(b.date ?? '') || a.created_at - b.created_at)

  const mStart = goal.metric_start ?? 0
  const mTarget = goal.metric_target ?? 0

  if (goal.metric_kind === 'total') {
    const sum = live.reduce((acc, e) => acc + e.value, 0)
    const denom = mTarget - mStart
    const score = denom === 0 ? (sum >= mTarget ? 1 : 0) : clamp01((sum - mStart) / denom)
    return { score, detail: `${sum}${unit} / ${mTarget}${unit}` }
  }

  if (goal.metric_kind === 'latest') {
    if (live.length === 0) return { score: 0, detail: `– / ${mTarget}${unit}` }
    const latest = live[live.length - 1].value
    const denom = mTarget - mStart
    const score = denom === 0 ? (latest === mTarget ? 1 : 0) : clamp01((latest - mStart) / denom)
    return { score, detail: `${latest}${unit} → ${mTarget}${unit}` }
  }

  if (goal.metric_kind === 'running_average') {
    if (live.length === 0) return { score: 0, detail: `–` }
    const byWeek = new Map<string, number[]>()
    for (const e of live) {
      const d = new Date(`${e.date}T00:00:00Z`)
      const dow = (d.getUTCDay() + 6) % 7
      const mon = addDaysISO(e.date!, -dow)
      const list = byWeek.get(mon) ?? []
      list.push(e.value)
      byWeek.set(mon, list)
    }
    const weeks = [...byWeek.entries()].sort(([a], [b]) => a.localeCompare(b))
    const slice = goal.metric_window_weeks > 0 ? weeks.slice(-goal.metric_window_weeks) : weeks
    let kept = 0
    for (const [, vals] of slice) {
      const avg = vals.reduce((a, b) => a + b, 0) / vals.length
      const ok = goal.metric_direction === 'below' ? avg <= mTarget : avg >= mTarget
      if (ok) kept++
    }
    const score = slice.length > 0 ? clamp01(kept / slice.length) : 0
    return { score, detail: `${kept}/${slice.length} wk` }
  }

  return { score: 0, detail: '' }
}

export function evaluateGoal(
  goal: Goal,
  ctx: GoalEvalContext,
  period: GoalPeriod = 'whole',
  today: string = new Date().toISOString().slice(0, 10),
  visited: Set<string> = new Set(),
): GoalEvaluation {
  const { start, end } = periodWindow(goal, period, today)
  const totalDays = Math.max(1, daysBetween(start, end))
  const elapsed = daysBetween(start, today)
  const expectedPace = today < start ? 0 : today >= end ? 1 : clamp01(elapsed / totalDays)

  if (visited.has(goal.id)) {
    return { progress: 0, expectedPace, onPace: true, windowStart: start, windowEnd: end, items: [], series: [] }
  }
  const nextVisited = new Set(visited)
  nextVisited.add(goal.id)

  const items: GoalItemScore[] = []
  const rowsOf = habitRowsOf(ctx.tasks)
  const myLinks = ctx.links.filter((l) => !l.deleted_at && l.goal_id === goal.id)

  for (const link of myLinks) {
    const weight = link.weight > 0 ? link.weight : 1
    if (link.target_kind === 'habit') {
      const series = ctx.tasks.find((t) => t.id === link.target_id && !t.deleted_at)
      if (!series) continue
      const r = scoreHabitForGoal(series, rowsOf(series), start, end, today, ctx.habitOpts)
      items.push({ id: link.id, kind: 'habit', label: series.title, score: r.score, weight, detail: `${r.kept}/${r.total}` })
    } else if (link.target_kind === 'project') {
      const proj = ctx.projects.find((p) => p.id === link.target_id && !p.deleted_at)
      if (!proj) continue
      const r = scoreTasksForGoal(ctx.tasks, (t) => t.project_id === proj.id)
      items.push({ id: link.id, kind: 'project', label: proj.name, score: r.score, weight, detail: `${r.done}/${r.total}` })
    } else if (link.target_kind === 'label') {
      const lbl = ctx.labels.find((l) => l.id === link.target_id && !l.deleted_at)
      if (!lbl) continue
      const r = scoreTasksForGoal(ctx.tasks, (t) => t.labels.includes(lbl.id))
      items.push({ id: link.id, kind: 'label', label: lbl.name, score: r.score, weight, detail: `${r.done}/${r.total}` })
    }
  }

  if (goal.metric_kind) {
    const r = scoreMetricForGoal(goal, ctx.entries, start, end)
    items.push({ id: `${goal.id}:metric`, kind: 'metric', label: goal.metric_unit || 'Metric', score: r.score, weight: 1, detail: r.detail })
  }

  const children = ctx.goals.filter((g) => !g.deleted_at && g.parent_id === goal.id && g.counts_towards_parent)
  for (const child of children) {
    const ev = evaluateGoal(child, ctx, period, today, nextVisited)
    const weight = child.weight > 0 ? child.weight : 1
    items.push({ id: child.id, kind: 'subgoal', label: child.title, score: ev.progress, weight, detail: `${Math.round(ev.progress * 100)}%` })
  }

  let progress = 0
  if (items.length === 0) {
    progress = goal.done_at > 0 ? 1 : 0
  } else {
    const wSum = items.reduce((a, x) => a + x.weight, 0)
    progress = wSum > 0 ? clamp01(items.reduce((a, x) => a + x.score * x.weight, 0) / wSum) : 0
  }

  const onPace = goal.done_at > 0 || progress >= expectedPace - 0.001

  // Build up to 8 sample points across [start, min(end, today)] for the progress-vs-pace chart.
  const series: GoalPoint[] = []
  const sampleEnd = today < end ? today : end
  if (sampleEnd >= start) {
    const span = daysBetween(start, sampleEnd)
    const steps = Math.min(8, Math.max(2, span + 1))
    for (let i = 0; i < steps; i++) {
      const offset = steps === 1 ? 0 : Math.round((span * i) / (steps - 1))
      const date = addDaysISO(start, offset)
      const exp = clamp01(daysBetween(start, date) / totalDays)
      const prog = i === steps - 1 ? progress : clamp01(progress * (offset / Math.max(1, span)))
      series.push({ date, progress: prog, expected: exp })
    }
  }

  return { progress, expectedPace, onPace, windowStart: start, windowEnd: end, items, series }
}
