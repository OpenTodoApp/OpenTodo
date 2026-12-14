// Goal write actions (OpenSpec change goals, design D1): every write goes
// through mutateMany (the op log), works offline, and clamps sub-goal dates in
// the same batch when a parent's dates narrow.
import { db } from './db'
import { nameId, uuid } from './ids'
import { mutateMany, type Change } from './ops'
import type { Goal } from './types'

export interface GoalInput {
  title: string
  start_date: string | null
  target_date: string | null
  parent_id?: string | null
  counts_towards_parent?: boolean
  weight?: number
  pinned_to_today?: boolean
  color?: string
  icon?: string | null
  metric_kind?: string
  metric_start?: number | null
  metric_target?: number | null
  metric_unit?: string
  metric_direction?: string
  metric_window_weeks?: number
}

/** Pure planner: clamp sub-goal dates when a parent's start/target dates narrow. */
export function planSubGoalDateClamps(parentId: string, startDate: string | null, targetDate: string | null, goals: readonly Goal[]): Change[] {
  const changes: Change[] = []
  for (const child of goals) {
    if (child.deleted_at || child.parent_id !== parentId) continue
    const patch: Record<string, unknown> = {}
    let nextStart = child.start_date
    let nextTarget = child.target_date
    if (startDate && nextStart && nextStart < startDate) {
      nextStart = startDate
      patch.start_date = startDate
    }
    if (targetDate && nextTarget && nextTarget > targetDate) {
      nextTarget = targetDate
      patch.target_date = targetDate
    }
    if (nextStart && nextTarget && nextTarget < nextStart) {
      patch.target_date = nextStart
    }
    if (Object.keys(patch).length > 0) {
      changes.push({ entity: 'goal', entityId: child.id, patch })
    }
  }
  return changes
}

export async function createGoal(input: GoalInput, now = Date.now()): Promise<string> {
  const id = uuid()
  await mutateMany([{
    entity: 'goal',
    entityId: id,
    patch: {
      title: input.title.trim(),
      start_date: input.start_date,
      target_date: input.target_date,
      parent_id: input.parent_id ?? null,
      counts_towards_parent: input.counts_towards_parent ?? false,
      weight: input.weight ?? 1,
      pinned_to_today: input.pinned_to_today ?? false,
      color: input.color ?? '',
      icon: input.icon ?? null,
      metric_kind: input.metric_kind ?? '',
      metric_start: input.metric_start ?? null,
      metric_target: input.metric_target ?? null,
      metric_unit: input.metric_unit ?? '',
      metric_direction: input.metric_direction ?? '',
      metric_window_weeks: input.metric_window_weeks ?? 0,
      done_at: 0,
      position: now,
      created_at: now,
      deleted_at: null,
    },
  }])
  return id
}

export async function updateGoal(id: string, patch: Partial<GoalInput> & { done_at?: number }): Promise<void> {
  const all = await db.goals.toArray()
  const existing = all.find((g) => g.id === id)
  const nextStart = patch.start_date !== undefined ? patch.start_date : existing?.start_date ?? null
  const nextTarget = patch.target_date !== undefined ? patch.target_date : existing?.target_date ?? null
  const clamps = planSubGoalDateClamps(id, nextStart, nextTarget, all)
  await mutateMany([{ entity: 'goal', entityId: id, patch }, ...clamps])
}

export async function deleteGoal(id: string, now = Date.now()): Promise<void> {
  await mutateMany([{ entity: 'goal', entityId: id, patch: { deleted_at: now } }])
}

export async function setGoalLink(goalId: string, targetKind: 'habit' | 'project' | 'label', targetId: string, weight = 1, now = Date.now()): Promise<string> {
  const id = nameId('goal-link', `${goalId}:${targetKind}:${targetId}`)
  await mutateMany([{
    entity: 'goal_link',
    entityId: id,
    patch: { goal_id: goalId, target_kind: targetKind, target_id: targetId, weight, created_at: now, deleted_at: null },
  }])
  return id
}

export async function removeGoalLink(linkId: string, now = Date.now()): Promise<void> {
  await mutateMany([{ entity: 'goal_link', entityId: linkId, patch: { deleted_at: now } }])
}

export async function logGoalMetric(goalId: string, date: string, value: number, note = '', now = Date.now()): Promise<string> {
  const id = uuid()
  await mutateMany([{
    entity: 'goal_metric_entry',
    entityId: id,
    patch: { goal_id: goalId, date, value, note, created_at: now, deleted_at: null },
  }])
  return id
}

/** Corrects a logged metric entry: its date, value or note. */
export async function updateGoalMetric(entryId: string, patch: { date?: string; value?: number; note?: string }): Promise<void> {
  await mutateMany([{ entity: 'goal_metric_entry', entityId: entryId, patch }])
}

export async function removeGoalMetric(entryId: string, now = Date.now()): Promise<void> {
  await mutateMany([{ entity: 'goal_metric_entry', entityId: entryId, patch: { deleted_at: now } }])
}
