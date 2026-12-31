// The Habits screen's model (OpenSpec changes habits-home D9, habits-complete D1,
// habit-own-order D2): every open habit by part of the day, in the person's own order
// within it (then by time and title), the graduated ones last, and the chosen day's progress. Shared by the desktop screen and the phone's,
// so both group, order and count alike. From the device's rows only, offline too.
import { useMemo } from 'react'
import { continuedIds, habitRowsOf, isGraduated, isOpenHabit } from '../../lib/habits'
import { dayProgress } from '../../lib/habitDay'
import { t } from '../../lib/i18n'
import { useLiveTasks } from '../../lib/liveTasks'
import { useProjects, useUserPrefsRow } from '../../lib/localData'
import { compareHabitsIn, habitPart, habitRank, HABIT_PARTS, type HabitPart } from '../../lib/habitOrder'
import { act } from '../actionError'
import { showUndoToast } from '../bulk/toastStore'
import type { Task } from '../../lib/types'
import type { HueName } from '../../ui'
import { habitHue } from './habitText'
import { useHabitOptions } from './useHabitOptions'

export type HabitGroup = HabitPart

export function groupOf(task: Task): HabitGroup {
  return habitPart(task)
}

export const GROUP_TITLE: Record<HabitGroup, () => string> = {
  morning: () => t('Morning'), afternoon: () => t('Afternoon'), evening: () => t('This Evening'), any: () => t('Any time'),
}

/** Move a habit to index `to` of its part as shown (`part`, the ids in order), with "Order changed" and Undo (habit-own-order D3). */
export type HabitMove = (part: readonly string[], id: string, to: number) => Promise<void>

export function useHabitsModel(day: string, today: string) {
  const tasks = useLiveTasks()
  const projects = useProjects()
  const opts = useHabitOptions()
  const stored = useUserPrefsRow()?.habits_manual_order
  const colours = useMemo(() => new Map(projects.map((p) => [p.id, p.color])), [projects])
  const model = useMemo(() => {
    const all = tasks ?? []
    const rowsOf = habitRowsOf(all)
    const continued = continuedIds(all)
    const habits = all.filter((x) => isOpenHabit(x) && !continued.has(x.id))
    const open = habits.filter((x) => !isGraduated(x)).sort(compareHabitsIn(habitRank(stored)))
    const graduated = habits.filter(isGraduated).sort((a, b) => (b.habit_graduated_at ?? 0) - (a.habit_graduated_at ?? 0))
    return {
      rowsOf, open, graduated,
      known: new Set(habits.map((x) => x.id)),
      groups: HABIT_PARTS.map((g) => ({ g, items: open.filter((x) => groupOf(x) === g) })).filter((x) => x.items.length > 0),
      count: open.length,
    }
  }, [tasks, stored])
  const move: HabitMove = (part, id, to) => {
    // The move loads on first use, so the sidebar's first load stays light (bundle budget).
    const p = import('../../lib/habitOrderMove').then((m) => m.moveHabit(stored, part, id, to, model.known)).then((r) => { if (r?.entry) showUndoToast(r.label, r.entry.id) })
    act(p)
    return p.catch(() => undefined)
  }
  const progress = useMemo(() => dayProgress(model.open, model.rowsOf, day, today, opts), [model, day, today, opts])
  const hue = (x: Task): HueName => habitHue(x, x.project_id ? colours.get(x.project_id) : null)
  return { loaded: tasks !== undefined, ...model, progress, opts, hue, move }
}

/** The lead line (habits-complete D9): "3 of 5 today", or "3 of 5" on an earlier day; nothing with no habit due. */
export function progressText(p: { kept: number; due: number }, isToday: boolean): string | undefined {
  if (!p.due) return undefined
  return isToday ? t('{kept} of {due} today', { kept: p.kept, due: p.due }) : t('{kept} of {of}', { kept: p.kept, of: p.due })
}
