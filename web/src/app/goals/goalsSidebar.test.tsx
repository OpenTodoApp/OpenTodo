// @vitest-environment happy-dom
// Sub-goals in the Goals sidebar (goals "Sub-goals in the sidebar"): nested under their
// parent, which folds on this device only and unfolds for the open goal.
import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, getMeta } from '../../lib/db'
import type { Goal } from '../../lib/types'
import { click, render, waitFor } from '../../ui/test-utils'
import { GoalsSidebar } from './GoalsSidebar'
import { FOLDED_GOALS_KEY } from '../../lib/goalTree'

const goal = (id: string, position: number, parent_id: string | null = null) => ({
  id, title: id, start_date: null, target_date: null, parent_id, counts_towards_parent: true, pinned_to_today: false,
  color: '', icon: null, metric_kind: '', metric_start: null, metric_target: null, metric_unit: '', metric_direction: '',
  metric_window_weeks: 0, done_at: 0, position, created_at: 0, deleted_at: null, _clock: {},
}) as unknown as Goal

const rows = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('[data-goal-row]')].map((li) => `${li.getAttribute('aria-level')}:${li.dataset.goalRow}`)

beforeEach(async () => {
  await db.delete()
  await db.open()
  await db.goals.bulkPut([goal('Fitness', 1), goal('Run', 2, 'Fitness'), goal('Reading', 3)])
})

describe('GoalsSidebar', () => {
  it('nests a sub-goal under its parent and folds it on this device', async () => {
    const view = await render(<GoalsSidebar route={{ view: 'goals' }} collapsed={false} />)
    await waitFor(() => rows(view.container).length === 3, 'three goal rows')
    expect(rows(view.container)).toEqual(['1:Fitness', '2:Run', '1:Reading'])
    expect(view.container.querySelector('[data-goal-row="Fitness"]')!.getAttribute('aria-expanded')).toBe('true')

    await click(view.container.querySelector<HTMLElement>('[data-goal-fold="Fitness"]')!)
    await waitFor(() => rows(view.container).length === 2, 'Run folded away')
    expect(await getMeta(FOLDED_GOALS_KEY, [])).toEqual(['Fitness'])
    expect(view.container.querySelector('[data-goal-row="Fitness"]')!.getAttribute('aria-expanded')).toBe('false')
  })

  it('shows the open sub-goal under a folded parent', async () => {
    await db.meta.put({ key: FOLDED_GOALS_KEY, value: ['Fitness'] })
    const view = await render(<GoalsSidebar route={{ view: 'goals', id: 'Run' }} collapsed={false} />)
    await waitFor(() => rows(view.container).length === 3, 'Run revealed')
    expect(await getMeta(FOLDED_GOALS_KEY, [])).toEqual(['Fitness'])
  })
})
