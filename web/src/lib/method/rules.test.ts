import { describe, expect, it } from 'vitest'
import fixture from '../../../../internal/digest/testdata/next_action_fixture.json'
import type { Label, Membership, Project, Section, Task } from '../types'
import { MethodRules, contextsOf, nextActions, oldSomeday, waitingTasks, withoutNextAction, type MethodInput } from './rules'
import { waitingGroups } from './groups'

const DAY = 86_400_000

function inputOf(f: typeof fixture): MethodInput {
  const memberships = new Map<string, Membership>(Object.entries(f.roles).map(([projectId, role]) => [projectId, { projectId, role, ownerId: 'other', members: [] } as Membership]))
  return {
    tasks: f.tasks.map((t) => ({ title: t.id, labels: [], priority: 4, due: null, ...t }) as unknown as Task),
    projects: f.projects.map((p) => ({ archived: false, deleted_at: null, ...p }) as unknown as Project),
    sections: f.sections as unknown as Section[],
    memberships, me: f.me, today: f.today,
  }
}

describe('shared vectors (internal/digest/testdata/next_action_fixture.json)', () => {
  const input = inputOf(fixture)
  const rules = new MethodRules(input)

  it('lists the projects without a next action', () => {
    expect(withoutNextAction(input).map((p) => p.id)).toEqual(fixture.expected.withoutNextAction)
  })

  it('finds each project next action', () => {
    for (const [projectId, want] of Object.entries(fixture.expected.nextAction)) {
      expect(rules.nextActionOf(projectId)?.id ?? null, projectId).toBe(want)
    }
    expect(nextActions(input).map((n) => n.task.id)).toEqual(['g2', 't1', 'm2', 'f1', 'me1', 'mv1', 'ch2', 'ro1'])
  })

  it('marks stalled projects', () => {
    expect(rules.working.filter((p) => rules.stalled(p.id, fixture.now)).map((p) => p.id)).toEqual(fixture.expected.stalled)
  })

  it('lists what waits', () => {
    expect(waitingTasks(input).map((t) => t.id)).toEqual(fixture.expected.waiting)
  })
})

describe('method-views scenarios', () => {
  const base = (tasks: Partial<Task>[]): MethodInput => ({
    tasks: tasks.map((t, i) => ({ id: `t${i}`, title: `t${i}`, labels: [], project_id: 'p', parent_id: null, position: i, created_at: 0, completed_at: null, start: null, blocked_by: [], assignee_id: null, section_id: null, deleted_at: null, ...t }) as Task),
    projects: [{ id: 'p', name: 'Garage', position: 1, archived: false, deleted_at: null } as unknown as Project],
    sections: [], memberships: new Map(), me: 'me', today: '2026-10-18',
  })

  it('Choices for the next action (choose-next-action): all open top-level tasks but the next action, none blocked or delegated', () => {
    const rules = new MethodRules(base([
      { id: 'wall' }, { id: 'later', start: '2026-11-01' }, { id: 'idea', start: 'someday' },
      { id: 'blocked', blocked_by: ['wall'] }, { id: 'ana', assignee_id: 'ana' }, { id: 'sub', parent_id: 'wall' }, { id: 'done', completed_at: 1 },
    ]))
    // After the next action: just above it, in its section (none here).
    expect(rules.nextActionChoices('p')).toEqual([
      { id: 'later', title: 't1', clearStart: '2026-11-01', moveTo: { position: -1000, section_id: null }, toSection: null },
      { id: 'idea', title: 't2', clearStart: 'someday', moveTo: { position: -1000, section_id: null }, toSection: null },
    ])
  })

  it('Choices without a next action only leave Someday or a later start: nothing moves', () => {
    const rules = new MethodRules(base([{ id: 'a', start: 'someday' }, { id: 'b', start: '2026-12-01' }]))
    expect(rules.nextActionChoices('p').map((c) => [c.id, c.clearStart, c.moveTo])).toEqual([['a', 'someday', null], ['b', '2026-12-01', null]])
  })

  it('A choice before the next action stays put; one after it moves just above it, between it and the task before it in its section, into its section', () => {
    const input = base([
      { id: 'idea', start: 'someday', section_id: 's1', position: 1 }, { id: 'first', section_id: 's1', position: 10 }, { id: 'wall', section_id: 's1', position: 20 },
      { id: 'paint', section_id: 's2', position: 5 },
    ])
    input.sections = [
      { id: 's1', project_id: 'p', name: 'Build', position: 1, deleted_at: null } as unknown as Section,
      { id: 's2', project_id: 'p', name: 'Finish', position: 2, deleted_at: null } as unknown as Section,
    ]
    const rules = new MethodRules(input)
    expect(rules.nextActionOf('p')?.id).toBe('first')
    expect(rules.nextActionChoices('p')).toEqual([
      { id: 'idea', title: 't0', clearStart: 'someday', moveTo: null, toSection: null },
      { id: 'wall', title: 't2', clearStart: null, moveTo: { position: 5.5, section_id: 's1' }, toSection: null },
      { id: 'paint', title: 't3', clearStart: null, moveTo: { position: 5.5, section_id: 's1' }, toSection: 'Build' },
    ])
  })

  it('First in order, then Blocker completed elsewhere', () => {
    const tasks: Partial<Task>[] = [{ id: 'done', completed_at: 1 }, { id: 'brackets', blocked_by: ['wall'] }, { id: 'wall' }]
    expect(new MethodRules(base(tasks)).nextActionOf('p')?.id).toBe('wall')
    tasks[2] = { id: 'wall', completed_at: 5 }
    expect(new MethodRules(base(tasks)).nextActionOf('p')?.id).toBe('brackets')
  })

  it('Assigned to someone else: no next action, but waiting', () => {
    const input = base([{ id: 'tap', assignee_id: 'ana' }])
    expect(new MethodRules(input).nextActionOf('p')).toBeNull()
    expect(waitingTasks(input).map((t) => t.id)).toEqual(['tap'])
    expect(withoutNextAction(input)).toEqual([])
  })

  it('Waiting on someone outside the app (people-outside-the-app D3): no next action, but waiting, under the name', () => {
    const input = base([{ id: 'quote', waiting_on: 'Marco', waiting_since: '2026-10-15' }, { id: 'drill', waiting_on: 'marco' }, { id: 'bank', waiting_on: 'Bank' }, { id: 'mine', waiting_on: 'Ana', assignee_id: 'me' }])
    const rules = new MethodRules(input)
    expect(rules.nextActionOf('p')?.id).toBe('mine')
    expect(waitingTasks(input).map((t) => t.id)).toEqual(['quote', 'drill', 'bank'])
    expect(withoutNextAction(input)).toEqual([])
    expect(waitingGroups(input).map((g) => [g.key, g.heading, g.tasks.map((t) => t.id)])).toEqual([
      ['outside:bank', 'Bank', ['bank']],
      ['outside:marco', 'Marco', ['quote', 'drill']],
    ])
  })

  it('Only Someday tasks and Only a deferred task', () => {
    expect(withoutNextAction(base([{ start: 'someday' }, { start: 'someday' }])).map((p) => p.name)).toEqual(['Garage'])
    expect(withoutNextAction(base([{ start: '2027-03-01' }]))).toEqual([])
  })

  it('Sequential project in Next: one step, nothing in Waiting, the next step after completing', () => {
    const seq = (tasks: Partial<Task>[], flow = 'sequential'): MethodInput => {
      const input = base(tasks)
      return { ...input, projects: [{ ...input.projects[0], flow_mode: flow }] }
    }
    const tasks: Partial<Task>[] = [{ id: 'van' }, { id: 'pack', assignee_id: 'ana' }, { id: 'keys', blocked_by: ['van'] }]
    expect(nextActions(seq(tasks)).map((n) => n.task.id)).toEqual(['van'])
    expect(waitingTasks(seq(tasks))).toEqual([])
    tasks[0] = { id: 'van', completed_at: 5 }
    expect(nextActions(seq(tasks)).map((n) => n.task.id)).toEqual([])
    expect(waitingTasks(seq(tasks)).map((t) => t.id)).toEqual(['pack'])
  })

  it('Empty area, then the area turned back into a project', () => {
    const area = base([{ completed_at: 5 }])
    expect(withoutNextAction(area).map((p) => p.name)).toEqual(['Garage'])
    const asArea = { ...area, projects: [{ ...area.projects[0], flow_mode: 'area' }] }
    expect(withoutNextAction(asArea)).toEqual([])
    expect(new MethodRules(asArea).stalled('p', Date.UTC(2026, 9, 18))).toBe(false)
  })

  it('Stalled, and a New project that is not', () => {
    const now = Date.UTC(2026, 9, 18)
    const old = base([{ created_at: Date.UTC(2026, 7, 1) }, { created_at: Date.UTC(2026, 7, 2), completed_at: Date.UTC(2026, 8, 1) }])
    expect(new MethodRules(old).stalled('p', now)).toBe(true)
    expect(new MethodRules(base([{ created_at: now - 5 * DAY }])).stalled('p', now)).toBe(false)
  })

  it('Two contexts, and a label that is not one', () => {
    const labels = new Map<string, Label>([
      ['a', { id: 'a', name: '@calls', deleted_at: null } as Label],
      ['b', { id: 'b', name: '@errands', deleted_at: null } as Label],
      ['c', { id: 'c', name: 'urgent', deleted_at: null } as Label],
    ])
    expect(contextsOf({ labels: ['a', 'b', 'c'] }, labels).map((l) => l.name)).toEqual(['@calls', '@errands'])
  })

  it('a project that needs no next action is never without one nor stalled (loop-next-structure D2)', () => {
    const input = base([{ id: 'idea', start: 'someday', created_at: 0 }])
    expect(new MethodRules(input).needsNextAction('p')).toBe(true)
    expect(new MethodRules(input).stalled('p', 100 * DAY)).toBe(true)
    ;(input.projects[0] as Project).no_next_action = true
    const rules = new MethodRules(input)
    expect(rules.needsNextAction('p')).toBe(false)
    expect(rules.stalled('p', 100 * DAY)).toBe(false)
  })

  it('a project that needs no next action has none listed (#3838)', () => {
    const input = base([{ id: 'first' }])
    expect(new MethodRules(input).nextActionOf('p')?.id).toBe('first')
    ;(input.projects[0] as Project).no_next_action = true
    expect(new MethodRules(input).nextActionOf('p')).toBeNull()
    expect(nextActions(input)).toEqual([])
  })

  it('old someday items are those older than 90 days, oldest first', () => {
    const now = Date.UTC(2026, 9, 18)
    const tasks = base([{ id: 'new', start: 'someday', created_at: now - 10 * DAY }, { id: 'old', start: 'someday', created_at: now - 200 * DAY }, { id: 'older', start: 'someday', created_at: now - 300 * DAY }]).tasks
    expect(oldSomeday(tasks, now).map((t) => t.id)).toEqual(['older', 'old'])
  })
})

describe('Next and Waiting groups', () => {
  it('Next groups by context, a task under each of its contexts, Anywhere last', async () => {
    const { nextGroups } = await import('./groups')
    const input = inputOf(fixture)
    const g2 = input.tasks.find((x) => x.id === 'g2')!
    g2.labels = ['calls', 'errands']
    const labels = [{ id: 'calls', name: '@calls', deleted_at: null }, { id: 'errands', name: '@errands', deleted_at: null }, { id: 'x', name: 'urgent', deleted_at: null }] as Label[]
    const groups = nextGroups(input, labels)
    expect(groups.map((g) => g.heading)).toEqual(['@calls', '@errands', 'Anywhere'])
    expect(groups[0].tasks.map((x) => x.id)).toEqual(['g2'])
    expect(groups[2].tasks.map((x) => x.id)).toEqual(['t1', 'm2', 'f1', 'me1', 'mv1', 'ch2', 'ro1'])
  })

  it('Waiting groups by person, then blocked tasks with their first open blocker', async () => {
    const { waitingGroups } = await import('./groups')
    const input = inputOf(fixture)
    ;(input.memberships as Map<string, Membership>).set('household', { projectId: 'household', role: 'editor', ownerId: 'ana', members: [{ userId: 'ana', name: 'Ana', email: 'ana@example.com' }] } as unknown as Membership)
    const groups = waitingGroups(input)
    expect(groups.map((g) => g.heading)).toEqual(['Ana', 'Blocked by another task'])
    expect(groups[0].tasks.map((x) => x.id)).toEqual(['h1', 'ho1'])
    expect(groups[1].tasks.map((x) => x.id)).toEqual(['g1', 'i1'])
    expect(groups[1].notes?.get('g1')).toBe('Waits for g2')
  })
})
