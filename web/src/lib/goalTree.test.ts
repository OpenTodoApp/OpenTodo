import { describe, expect, it } from 'vitest'
import type { Goal } from './types'
import { goalTreeRows } from './goalTree'

const goal = (id: string, parent_id: string | null = null) => ({ id, title: id, parent_id }) as Goal
const shape = (rows: ReturnType<typeof goalTreeRows>) => rows.map((r) => `${'-'.repeat(r.depth)}${r.goal.id}${r.parent ? (r.folded ? '+' : 'v') : ''}`)

describe('goalTreeRows', () => {
  const open = [goal('fit'), goal('run', 'fit'), goal('read'), goal('5k', 'run'), goal('swim', 'fit')]

  it('nests sub-goals under their parent in the given order', () => {
    expect(shape(goalTreeRows(open, new Set()))).toEqual(['fitv', '-runv', '--5k', '-swim', 'read'])
  })

  it('hides the rows under a folded goal', () => {
    expect(shape(goalTreeRows(open, new Set(['run'])))).toEqual(['fitv', '-run+', '-swim', 'read'])
    expect(shape(goalTreeRows(open, new Set(['fit'])))).toEqual(['fit+', 'read'])
  })

  it('unfolds the ancestors of the open goal without a write', () => {
    expect(shape(goalTreeRows(open, new Set(['fit', 'run']), '5k'))).toEqual(['fitv', '-runv', '--5k', '-swim', 'read'])
  })

  it('shows a sub-goal of a goal that is not open as a root', () => {
    expect(shape(goalTreeRows([goal('run', 'done'), goal('5k', 'run')], new Set()))).toEqual(['runv', '-5k'])
  })

  it('ignores a fold on a goal without open sub-goals', () => {
    expect(shape(goalTreeRows([goal('read')], new Set(['read'])))).toEqual(['read'])
  })

  it('keeps every goal of a cycle', () => {
    expect(shape(goalTreeRows([goal('a', 'b'), goal('b', 'a')], new Set()))).toEqual(['av', '-b'])
  })
})
